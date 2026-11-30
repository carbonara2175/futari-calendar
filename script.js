"use strict";

const owners = {
  husband: { label: "夫", shortLabel: "夫" },
  wife: { label: "妻", shortLabel: "妻" },
  both: { label: "ふたり", shortLabel: "共" },
};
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

// 起動時の今日とその前後に確認用の予定を置く。予定時刻は日本時間の表示用データ。
function createSampleEvents(today) {
  const year = today.getUTCFullYear();
  const month = today.getUTCMonth();
  const day = today.getUTCDate();

  return new Map([
    [+createDate(year, month, day - 1), [
      { title: "友人とランチ", owner: "wife", start: "12:00" },
    ]],
    [+today, [
      { title: "家で過ごす休日", owner: "both" },
      { title: "取引先との定例ミーティング", owner: "husband", start: "09:30", end: "10:30" },
      { title: "歯科検診", owner: "wife", start: "14:00", end: "15:00" },
      { title: "夕食の買い出し", owner: "both", start: "18:00" },
    ]],
    [+createDate(year, month, day + 1), [
      { title: "日帰り出張", owner: "husband" },
    ]],
  ]);
}

let today = getToday();
let selectedDate = today;
const sampleEvents = createSampleEvents(today);

function getEvents(date) {
  return sampleEvents.get(+date) ?? [];
}

function createEventChip(event) {
  const owner = owners[event.owner];
  const chip = createElement("span", `event-chip owner-${event.owner}`);
  chip.append(
    createElement("span", "chip-owner chip-owner-full", owner.label),
    createElement("span", "chip-owner chip-owner-short", owner.shortLabel),
    createElement("span", "chip-title", event.title),
  );
  return chip;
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
  button.setAttribute("aria-label", `${date.getUTCFullYear()}年${dateLabel(date)}、予定${events.length}件`);
  button.setAttribute("aria-pressed", String(+date === +selectedDate));
  if (+date === +today) button.setAttribute("aria-current", "date");

  const number = createElement("span", "day-number", date.getUTCDate());
  const eventPreview = createElement("span", "day-events");
  for (const event of events.slice(0, 3)) {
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
  if (!event.start) return "終日";
  if (!event.end) return event.start;
  return `${event.start}〜${event.end}`;
}

// 月間マスの表示上限にかかわらず、選択日では全件を表示する。
function renderAgenda() {
  selectedHeading.textContent = dateLabel(selectedDate);
  const dateDescription = createElement("span", "visually-hidden", `${dateLabel(selectedDate)}の予定`);
  const events = getEvents(selectedDate);
  if (events.length === 0) {
    dayAgenda.replaceChildren(dateDescription, createElement("p", "empty-state", "予定はありません"));
    return;
  }

  const list = createElement("ul", "agenda-list");
  for (const event of events) {
    const item = createElement("li", `agenda-item owner-${event.owner}`);
    item.append(
      createElement("strong", "agenda-title", event.title),
      createElement("span", "owner-tag", owners[event.owner].label),
      createElement("span", "agenda-time", displayTime(event)),
    );
    list.append(item);
  }
  dayAgenda.replaceChildren(dateDescription, list);
}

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

renderCalendar();
renderAgenda();
