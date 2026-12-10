"use strict";

const categoryNames = {
  add_subtract: "Сложение и вычитание",
  multiply_subtract: "Умножение и вычитание",
  multiply_add: "Умножение и сложение",
  divide_add: "Деление и сложение",
  three_steps: "Три операции"
};
let results;
let cases = [];
let visibleCount = 50;
const find = (id) => document.getElementById(id);
const percent = (value) => value === null ? "—" : (100 * value).toLocaleString("ru-RU", {maximumFractionDigits: 1}) + "%";

function node(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

function badge(row) {
  if (!row) return node("span", "badge pending", "Ожидается");
  if (row.parsed_answer === null) return node("span", "badge format", "Формат");
  return node("span", "badge " + (row.score === 1 ? "correct" : "wrong"), row.score === 1 ? "Верно" : "Ошибка");
}

function renderChart() {
  const category = find("chart-category").value;
  const stats = category === "all" ? results.by_condition : results.by_category[category];
  find("chart").replaceChildren();
  find("metrics").replaceChildren();
  for (const condition of results.conditions) {
    const value = stats[condition.id];
    const column = node("div", "bar-column");
    column.append(node("div", "bar-value", percent(value.accuracy)));
    const space = node("div", "bar-space");
    const style = "bar" + (condition.id.startsWith("step_by_step") ? " steps" : "") + (condition.id.endsWith("_noise") ? " noise" : "");
    const bar = node("div", style);
    bar.style.height = (100 * (value.accuracy || 0)) + "%";
    bar.setAttribute("role", "img");
    bar.setAttribute("aria-label", condition.label + ": " + percent(value.accuracy));
    space.append(bar);
    column.append(space, node("div", "bar-label", condition.label), node("div", "bar-sample", value.correct + " из " + value.n));
    find("chart").append(column);
    const row = node("tr");
    const seconds = value.median_latency_ms === null ? "—" : (value.median_latency_ms / 1000).toLocaleString("ru-RU", {maximumFractionDigits: 2}) + " с";
    for (const text of [condition.label, value.correct + " / " + value.n, value.format_errors, value.truncated, seconds]) row.append(node("td", "", text));
    find("metrics").append(row);
  }
  renderPairs(category);
}

function renderPairs(category) {
  const pairs = category === "all" ? results.paired : results.paired_by_category[category];
  const labels = {clean: "Без лишней информации", noise: "С отвлекающим фактом"};
  find("paired").replaceChildren();
  for (const key of ["clean", "noise"]) {
    const pair = pairs[key];
    const card = node("article", "paired-card");
    const delta = pair.difference_pp;
    const text = delta === null ? "—" : (delta > 0 ? "+" : "") + delta.toLocaleString("ru-RU", {maximumFractionDigits: 1}) + " п. п.";
    card.append(node("h3", "", labels[key]), node("div", "paired-difference", text));
    card.append(node("p", "", "Изменение точности при пошаговом решении. Исправлено: " + pair.improved + "; испорчено: " + pair.worsened + ". Сопоставлено задач: " + pair.n + "."));
    find("paired").append(card);
  }
  const clean = pairs.clean;
  const noise = pairs.noise;
  if (clean.n && noise.n) {
    const describe = (pair) => {
      const value = pair.difference_pp;
      return (value > 0 ? "выше на " : value < 0 ? "ниже на " : "не изменилась: ") + Math.abs(value).toLocaleString("ru-RU", {maximumFractionDigits: 1}) + " п. п.";
    };
    find("takeaway").textContent = "На сопоставленных задачах без отвлекающих фактов точность с пошаговой инструкцией " + describe(clean) + "; с лишней информацией — " + describe(noise) + ".";
  } else {
    find("takeaway").textContent = "Для парного сравнения этого типа задач пока недостаточно собранных ответов.";
  }
}

function filteredCases() {
  const query = find("search").value.trim().toLocaleLowerCase("ru-RU");
  const category = find("case-category").value;
  const status = find("case-status").value;
  return cases.filter((item) => {
    if (category !== "all" && item.category !== category) return false;
    if (query && !(item.case_id + " " + item.question).toLocaleLowerCase("ru-RU").includes(query)) return false;
    const rows = item.rows;
    const values = Object.values(rows);
    if (status === "correct" && !(values.length === 4 && values.every((row) => row.score === 1))) return false;
    if (status === "wrong" && !(values.length === 4 && values.every((row) => row.score === 0))) return false;
    if (status === "error" && !values.some((row) => row.score === 0)) return false;
    if (status === "format" && !Object.values(rows).some((row) => row.parsed_answer === null)) return false;
    const comparisons = [["baseline", "step_by_step"], ["baseline_noise", "step_by_step_noise"]];
    if (status === "improved" && !comparisons.some(([a, b]) => rows[a] && rows[b] && rows[a].score < rows[b].score)) return false;
    if (status === "worsened" && !comparisons.some(([a, b]) => rows[a] && rows[b] && rows[a].score > rows[b].score)) return false;
    return true;
  });
}

function renderCases() {
  const selected = filteredCases();
  find("cases").replaceChildren();
  find("found").textContent = "Найдено задач: " + selected.length + ". Показано: " + Math.min(selected.length, visibleCount) + ".";
  for (const item of selected.slice(0, visibleCount)) {
    const row = node("tr");
    const cell = node("td");
    const button = node("button", "case-button");
    button.type = "button";
    button.append(node("span", "case-code", item.case_id + " · " + (categoryNames[item.category] || item.category)), node("span", "case-question", item.question));
    button.addEventListener("click", () => openCase(item));
    cell.append(button);
    row.append(cell);
    for (const condition of results.conditions) {
      const resultCell = node("td");
      resultCell.append(badge(item.rows[condition.id]));
      row.append(resultCell);
    }
    find("cases").append(row);
  }
  if (!selected.length) {
    const row = node("tr");
    const cell = node("td", "muted", "По этим фильтрам задач нет. Попробуй изменить поиск или условия.");
    cell.colSpan = 5;
    row.append(cell);
    find("cases").append(row);
  }
  find("more").hidden = selected.length <= visibleCount;
}

function openCase(item) {
  find("detail-id").textContent = item.case_id + " · " + (categoryNames[item.category] || item.category);
  find("detail-question").textContent = item.question;
  find("detail-expected").textContent = item.expected;
  find("detail-answers").replaceChildren();
  for (const condition of results.conditions) {
    const row = item.rows[condition.id];
    const card = node("article", "answer-card");
    const heading = node("h3", "", condition.label);
    heading.append(badge(row));
    card.append(heading);
    if (row) {
      card.append(node("pre", "", row.answer || "(Пустой ответ)"));
      card.append(node("p", "answer-meta", "Итог: " + (row.parsed_answer === null ? "не распознан" : row.parsed_answer) + ". " + row.reason + (row.done_reason === "length" ? ". Достигнут предел длины ответа." : "")));
      const prompt = node("details");
      prompt.append(node("summary", "", "Полный запрос"), node("pre", "", row.prompt));
      card.append(prompt);
    } else {
      card.append(node("p", "muted", "Ответ ещё не собран."));
    }
    find("detail-answers").append(card);
  }
  find("detail").showModal();
}

async function load() {
  try {
    const response = await fetch("results.json", {cache: "no-store"});
    if (!response.ok) throw new Error("Results unavailable");
    results = await response.json();
    find("case-count").textContent = results.cases;
    find("response-count").textContent = results.observations.toLocaleString("ru-RU");
    find("load-status").textContent = results.complete
      ? "Сбор завершён: 1000 ответов на 250 задач. Ниже — результаты сохранённых запусков."
      : "Сбор продолжается: сохранено " + results.observations + " из 1000 ответов. Все показатели предварительные.";
    find("load-status").classList.toggle("complete", results.complete);
    for (const selectId of ["chart-category", "case-category"]) {
      for (const category of Object.keys(results.by_category)) {
        const option = node("option", "", categoryNames[category] || category);
        option.value = category;
        find(selectId).append(option);
      }
    }
    const grouped = new Map();
    for (const row of results.records) {
      if (!grouped.has(row.case_id)) grouped.set(row.case_id, {...row, rows: {}});
      grouped.get(row.case_id).rows[row.condition] = row;
    }
    cases = Array.from(grouped.values());
    for (const id of ["chart-category", "case-category", "case-status", "search"]) find(id).disabled = false;
    find("updated").textContent = "Данные сформированы: " + new Date(results.generated_at).toLocaleString("ru-RU");
    renderChart();
    renderCases();
  } catch (error) {
    find("load-status").textContent = "Не удалось загрузить результаты. Попробуй обновить страницу позднее.";
  }
}

find("chart-category").addEventListener("change", renderChart);
for (const id of ["case-category", "case-status", "search"]) {
  find(id).addEventListener(id === "search" ? "input" : "change", () => {visibleCount = 50; renderCases();});
}
find("more").addEventListener("click", () => {visibleCount += 50; renderCases();});
find("close-detail").addEventListener("click", () => find("detail").close());
find("detail").addEventListener("click", (event) => {
  if (event.target === find("detail")) {
    const bounds = find("detail").getBoundingClientRect();
    if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) find("detail").close();
  }
});
load();
