"use strict";

const owners = Object.freeze({ husband: "夫", wife: "妻", both: "ふたり" });
const defaultEventOwner = "husband"; // ログイン導入後は本人の区分を初期値にする。
const eventCategories = Object.freeze({
  work: "仕事・出張",
  dining: "飲み会・外食",
  medical: "通院",
  travel: "旅行・お出かけ",
  errands: "買い物・用事",
  family: "家族・行事",
  other: "趣味・その他",
});
const eventFields = [
  "title", "owner", "startDate", "endDate", "startTime", "endTime", "category", "memo",
];

function isEventDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith("0000")) return false;
  const date = new Date(value + "T00:00:00Z");
  return Number.isFinite(+date) && date.toISOString().slice(0, 10) === value;
}

function isEventTime(value) {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
}

// YYYY-MM-DD と HH:mm は桁がそろっているので、文字列のまま前後を比較できる。
function validateEvent(event) {
  if (!event.title.trim()) {
    return { field: "title", message: "予定名を入力してください。" };
  }
  if (!Object.hasOwn(owners, event.owner)) {
    return { field: "owner", message: "誰の予定かを選択してください。" };
  }
  if (!isEventDate(event.startDate)) {
    return { field: "startDate", message: "開始日に有効な日付を入力してください。" };
  }
  if (event.endDate && !isEventDate(event.endDate)) {
    return { field: "endDate", message: "終了日に有効な日付を入力してください。" };
  }
  const lastDate = event.endDate || event.startDate;
  if (lastDate < event.startDate) {
    return { field: "endDate", message: "終了日は開始日以降にしてください。" };
  }
  if (event.startTime && !isEventTime(event.startTime)) {
    return { field: "startTime", message: "開始時刻に有効な時刻を入力してください。" };
  }
  if (event.endTime && !isEventTime(event.endTime)) {
    return { field: "endTime", message: "終了時刻に有効な時刻を入力してください。" };
  }
  if (event.endTime && !event.startTime) {
    return { field: "startTime", message: "終了時刻を指定する場合は、開始時刻も入力してください。" };
  }
  if (lastDate === event.startDate && event.endTime && event.endTime < event.startTime) {
    return { field: "endTime", message: "同じ日の終了時刻は開始時刻以降にしてください。" };
  }
  if (event.category && !Object.hasOwn(eventCategories, event.category)) {
    return { field: "category", message: "一覧からカテゴリを選択してください。" };
  }
  return null;
}

function eventsForDate(events, date) {
  return events.filter((event) =>
    event.startDate <= date && date <= (event.endDate || event.startDate)
  );
}

// 編集ではIDと作成日時を引き継ぎ、新規の場合だけランダムなIDを作る。
function createEventRecord(values, previous) {
  const timestamp = new Date().toISOString();
  return {
    ...values,
    id: previous?.id ?? Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) =>
      byte.toString(16).padStart(2, "0")
    ).join(""),
    createdAt: previous?.createdAt ?? timestamp,
    updatedAt: timestamp,
  };
}
