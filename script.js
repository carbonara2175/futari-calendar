"use strict";

const weekdays = ["日", "月", "火", "水", "木", "金", "土"];
const japanDate = new Intl.DateTimeFormat("ja-JP", {
  timeZone: "Asia/Tokyo",
  year: "numeric",
  month: "numeric",
  day: "numeric",
});

const monthHeading = document.querySelector("#month-heading");
const calendarDays = document.querySelector("#calendar-days");
const selectedHeading = document.querySelector("#selected-heading");
const dayAgenda = document.querySelector("#day-agenda");
const agendaStatus = document.querySelector("#agenda-status");
const addEventButton = document.querySelector("#add-event");
const editor = document.querySelector("#event-editor");
const form = document.querySelector("#event-form");
const editorHeading = document.querySelector("#editor-heading");
const editorError = document.querySelector("#event-error");
const saveButton = document.querySelector("#save-event");
const deleteButton = document.querySelector("#delete-event");

// 日本時間で今日の年月日を取り出し、日付だけを UTC の日付として保持する。
function getToday() {
  const parts = {};
  for (const part of japanDate.formatToParts(new Date())) {
    if (part.type !== "literal") parts[part.type] = Number(part.value);
  }
  return createDate(parts.year, parts.month - 1, parts.day);
}

// UTC の年月日を使い、端末のタイムゾーンや夏時間に左右されずに日付を計算する。
function createDate(year, month, day) {
  const date = new Date(0);
  date.setUTCFullYear(year, month, day);
  return date;
}

function dateLabel(date) {
  return `${date.getUTCMonth() + 1}月${date.getUTCDate()}日（${weekdays[date.getUTCDay()]}）`;
}

function createElement(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

let today = getToday();
let selectedDate = today;
let snapshot = eventStore.load();
let editingEvent = null;
let followStartDate = false;
let focusEventId = null;
let invalidInput = null;

function calendarDateKey(date) {
  return date.toISOString().split("T")[0];
}

function getEvents(date) {
  return eventsForDate(snapshot.events ?? [], calendarDateKey(date));
}

function createEventChip(event) {
  return createElement("span", `event-chip owner-${event.owner}`, event.title);
}

function createDayCell(date) {
  const cell = createElement("td");
  const weekday = date.getUTCDay();
  if (weekday === 0) cell.classList.add("sunday");
  if (weekday === 6) cell.classList.add("saturday");

  const events = getEvents(date);
  const button = createElement("button", "day");
  button.type = "button";
  button.dataset.date = +date;
  const previewEvents = events.slice(0, 3);
  // マスでは区分の接頭文字を省き、読み上げでは予定名と区分を伝える。
  const description = previewEvents.map((event) => `${event.title}（${owners[event.owner]}）`).join("、");
  const dayLabel = `${date.getUTCFullYear()}年${dateLabel(date)}、予定${events.length}件`;
  button.setAttribute("aria-label", description ? `${dayLabel}、${description}` : dayLabel);
  button.setAttribute("aria-pressed", String(+date === +selectedDate));
  if (+date === +today) button.setAttribute("aria-current", "date");

  const number = createElement("span", "day-number", date.getUTCDate());
  const eventPreview = createElement("span", "day-events");
  for (const event of previewEvents) {
    eventPreview.append(createEventChip(event));
  }
  if (events.length > 3) {
    eventPreview.append(createElement("span", "overflow-count", `＋${events.length - 3}件`));
  }
  button.append(number, eventPreview);
  cell.append(button);
  return cell;
}

// 選択日が属する月を描画する。月初の曜日から空欄の数を決める。
function renderCalendar() {
  const year = selectedDate.getUTCFullYear();
  const month = selectedDate.getUTCMonth();
  const firstWeekday = createDate(year, month, 1).getUTCDay();
  const daysInMonth = createDate(year, month + 1, 0).getUTCDate();
  const weeks = Math.ceil((firstWeekday + daysInMonth) / 7);
  const rows = document.createDocumentFragment();

  monthHeading.textContent = `${year}年${month + 1}月`;
  for (let week = 0; week < weeks; week++) {
    const row = createElement("tr");
    for (let weekday = 0; weekday < 7; weekday++) {
      const day = week * 7 + weekday - firstWeekday + 1;
      const cell = day >= 1 && day <= daysInMonth
        ? createDayCell(createDate(year, month, day))
        : createElement("td", "outside-month");
      row.append(cell);
    }
    rows.append(row);
  }
  calendarDays.replaceChildren(rows);
}

function displayTime(event) {
  return event.startTime ? `${event.startTime}〜${event.endTime}` : "終日";
}

// 月間マスの表示上限にかかわらず、選択日では全件を表示する。
function renderAgenda() {
  const label = dateLabel(selectedDate);
  selectedHeading.textContent = label;
  const events = getEvents(selectedDate);
  if (events.length === 0) {
    const message = snapshot.error ? "予定を表示できません" : "予定はありません";
    agendaStatus.textContent = `${label}、${message}`;
    dayAgenda.replaceChildren(createElement("p", "empty-state", message));
    return;
  }

  const list = createElement("ul", "agenda-list");
  for (const event of events) {
    const item = createElement("li");
    const button = createElement("button", `agenda-item owner-${event.owner}`);
    button.type = "button";
    button.dataset.eventId = event.id;
    button.append(
      createElement("strong", "agenda-title", event.title),
      createElement("span", "owner-tag", owners[event.owner]),
      createElement("span", "agenda-time", displayTime(event)),
    );
    if (event.category) {
      button.append(createElement("span", "agenda-category", eventCategories[event.category]));
    }
    button.append(createElement("span", "agenda-edit", "編集"));
    if (event.memo) button.append(createElement("span", "agenda-memo", event.memo));

    button.addEventListener("click", () => openEditor(event));
    item.append(button);
    list.append(item);
  }
  agendaStatus.textContent = `${label}、予定${events.length}件`;
  dayAgenda.replaceChildren(list);
}

function clearEditorError() {
  editorError.hidden = true;
  editorError.textContent = "";
  invalidInput?.removeAttribute("aria-invalid");
  invalidInput?.removeAttribute("aria-describedby");
  invalidInput = null;
}

function showEditorError(message, field) {
  editorError.textContent = message;
  editorError.hidden = false;
  if (field) {
    invalidInput = form.elements.namedItem(field);
    invalidInput.setAttribute("aria-invalid", "true");
    invalidInput.setAttribute("aria-describedby", "event-error");
  }
  (invalidInput ?? editorError).focus();
}

function fillOptions(select, options) {
  for (const [value, label] of Object.entries(options)) {
    const option = createElement("option", "", label);
    option.value = value;
    select.append(option);
  }
}

function openEditor(event = null) {
  editingEvent = event;
  focusEventId = event?.id ?? null;
  followStartDate = event === null;
  const date = calendarDateKey(selectedDate);
  const values = event ?? { owner: defaultEventOwner, startDate: date, endDate: date };

  // 予定は保存するまで変更せず、フォームへ値だけを写す。
  for (const field of eventFields) {
    form.elements.namedItem(field).value = values[field] ?? "";
  }
  clearEditorError();
  editorHeading.textContent = event ? "予定を編集" : "予定を追加";
  deleteButton.hidden = !event;
  editor.showModal();
  editor.scrollTop = 0;
}

function persistEvents(events) {
  const result = eventStore.save(events, snapshot);
  if (result.error) {
    showEditorError(result.error);
    return;
  }
  snapshot = result;
  renderCalendar();
  renderAgenda();
  editor.close();
}

fillOptions(form.elements.owner, owners);
fillOptions(form.elements.category, eventCategories);
addEventButton.addEventListener("click", () => openEditor());
document.querySelector("#cancel-edit").addEventListener("click", () => editor.close());
editor.addEventListener("close", () => {
  // 再描画で編集元が置き換わった場合も、同じ予定か追加ボタンに戻す。
  const previousButton = Array.from(dayAgenda.querySelectorAll("button")).find(
    (button) => button.dataset.eventId === focusEventId
  );
  (previousButton ?? addEventButton).focus();
});

form.elements.endDate.addEventListener("input", () => { followStartDate = false; });
form.elements.startDate.addEventListener("change", () => {
  if (followStartDate) form.elements.endDate.value = form.elements.startDate.value;
});

form.addEventListener("submit", (event) => {
  event.preventDefault();
  if (!editor.open || saveButton.disabled) return;
  clearEditorError();

  for (const field of ["startDate", "endDate", "startTime", "endTime"]) {
    const input = form.elements.namedItem(field);
    if (input.validity.badInput) {
      showEditorError("日付・時刻の入力を確認してください。", field);
      return;
    }
  }
  const values = Object.fromEntries(new FormData(form));
  values.title = values.title.trim();
  values.memo = values.memo.trim();
  const issue = validateEvent(values);
  if (issue) {
    showEditorError(issue.message, issue.field);
    return;
  }

  let record;
  try {
    record = createEventRecord(values, editingEvent);
  } catch {
    showEditorError("予定データを作成できませんでした。もう一度お試しください。");
    return;
  }

  saveButton.disabled = true;
  const events = snapshot.events ?? [];
  const updated = editingEvent
    ? events.map((existing) => existing.id === record.id ? record : existing)
    : [...events, record];
  persistEvents(updated);
  saveButton.disabled = false;
});

deleteButton.addEventListener("click", () => {
  if (!editor.open || !editingEvent) return;
  if (!window.confirm("この予定を削除しますか？ 複数日の予定はすべての日付から削除されます。")) return;
  clearEditorError();
  persistEvents(snapshot.events.filter((event) => event.id !== editingEvent.id));
});

// 月移動では移動先の1日を選ぶ。月末からの移動でも翌々月にはみ出さない。
function moveMonth(offset) {
  today = getToday();
  selectedDate = createDate(selectedDate.getUTCFullYear(), selectedDate.getUTCMonth() + offset, 1);
  renderCalendar();
  renderAgenda();
}

document.querySelector("#previous-month").addEventListener("click", () => moveMonth(-1));
document.querySelector("#next-month").addEventListener("click", () => moveMonth(1));
document.querySelector("#today").addEventListener("click", () => {
  today = getToday();
  selectedDate = today;
  renderCalendar();
  renderAgenda();
});

// 日付を選ぶときはボタンを作り直さず、キーボードフォーカスを維持する。
calendarDays.addEventListener("click", (event) => {
  const dayButton = event.target.closest("button[data-date]");
  if (!dayButton) return;

  calendarDays.querySelector('[aria-pressed="true"]')?.setAttribute("aria-pressed", "false");
  dayButton.setAttribute("aria-pressed", "true");
  selectedDate = new Date(Number(dayButton.dataset.date));

  calendarDays.querySelector('[aria-current="date"]')?.removeAttribute("aria-current");
  today = getToday();
  calendarDays.querySelector(`[data-date="${+today}"]`)?.setAttribute("aria-current", "date");
  renderAgenda();
});

if (snapshot.error) {
  const storageError = document.querySelector("#storage-error");
  storageError.textContent = snapshot.error;
  storageError.hidden = false;
}
renderCalendar();
renderAgenda();
