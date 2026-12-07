import os

import json
import sqlite3

import django

from django.db import connection

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings")
django.setup()

from library.models import AvailableTable, Book, BookCopy, BookSelection


def main():
    print("Книг в общем каталоге:", Book.objects.count())

    # Задание 1. Напишите четыре ORM-запроса по своему варианту.
    books = Book.objects.filter(author="Горький").values("id", "title")

    print("Книги Горького:")
    for book in books:
        print(book["id"], book["title"])
    # Добавьте в личную подборку книги из пятого пункта.
    earliest_books = Book.objects.order_by("publication_year", "id")[:5]

    print("Пять самых ранних книг:")
    for book in earliest_books:
        print(book.id, book.title, book.publication_year)
    # Задание 3. Сохраните пять полученных результатов в results.sqlite3.
    poems = BookCopy.objects.filter(book__genre="поэма").select_related("book")

    print("Поэмы и доступные экземпляры:")
    for copy in poems:
        print(copy.book.id, copy.book.title, copy.available_copies)

    # Задание 4.
    books_before_1850 = Book.objects.filter(publication_year__lt=1850).count()

    print("Книг до 1850 года:", books_before_1850)

    # Задание 5.
    for book_id in [1, 19, 26]:
        BookSelection.objects.get_or_create(book_id=book_id)

    print(
        "ID книг в подборке:",
        list(BookSelection.objects.order_by("book_id").values_list("book_id", flat=True)),
    )

    # 2.1

    with connection.cursor() as cursor:
        cursor.execute(
            "SELECT id, title FROM library.books WHERE author = %s",
            ["Горький"],
        )
        sql_books = cursor.fetchall()

    print("SQL — книги Горького:")
    for book_id, title in sql_books:
        print(book_id, title)

    # 2.2

    with connection.cursor() as cursor:
        cursor.execute("""
            SELECT id, title, publication_year
            FROM library.books
            ORDER BY publication_year ASC, id ASC
            LIMIT 5
        """)
        sql_earliest_books = cursor.fetchall()

    print("SQL — пять самых ранних книг:")
    for book_id, title, year in sql_earliest_books:
        print(book_id, title, year)

    # 2.3
    with connection.cursor() as cursor:
        cursor.execute("""
            SELECT b.id, b.title, c.available_copies
            FROM library.books AS b
            JOIN library.copies AS c ON b.id = c.book_id
            WHERE b.genre = 'поэма'
        """)
        sql_poems = cursor.fetchall()

    print("SQL — поэмы и доступные экземпляры:")
    for book_id, title, available_copies in sql_poems:
        print(book_id, title, available_copies)

    # 2.4
    with connection.cursor() as cursor:
        cursor.execute("""
            SELECT COUNT(*)
            FROM library.books
            WHERE publication_year < 1850
        """)
        sql_count = cursor.fetchone()[0]

    print("SQL — книг до 1850 года:", sql_count)

    # Подготвка запросов.
    results = {
        1: list(books),
        2: list(earliest_books.values("id", "title", "publication_year")),
        3: list(poems.values("book_id", "book__title", "available_copies")),
        4: books_before_1850,
        5: list(
            BookSelection.objects.order_by("book_id")
            .values_list("book_id", flat=True)
        ),
    }

    # Создаем базу и записываем запросы.
    with sqlite3.connect("results.sqlite3") as local_db:
        local_db.execute("""
            CREATE TABLE IF NOT EXISTS results (
                task_no INTEGER PRIMARY KEY,
                result_json TEXT NOT NULL
            )
        """)

        for task_no, result in results.items():
            local_db.execute("""
                INSERT INTO results (task_no, result_json)
                VALUES (?, ?)
                ON CONFLICT(task_no) DO UPDATE
                SET result_json = excluded.result_json
            """, (task_no, json.dumps(result, ensure_ascii=False)))

    print("Результаты сохранены в results.sqlite3")

    # Чтение сохранненых данных.
    with sqlite3.connect("results.sqlite3") as local_db:
        saved_results = local_db.execute("""
            SELECT task_no, result_json
            FROM results
            ORDER BY task_no
        """).fetchall()

    print("Данные из SQLite:")
    for task_no, result_json in saved_results:
        print(f"Задание {task_no}:", json.loads(result_json))

if __name__ == "__main__":
    main()
