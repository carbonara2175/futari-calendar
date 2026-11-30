"use strict";

const eventStorageKey = "futari-calendar-events-v1";

function isEventTimestamp(value) {
  return typeof value === "string" && Number.isFinite(Date.parse(value)) &&
    new Date(value).toISOString() === value;
}

function isStoredEvent(event) {
  return event !== null && typeof event === "object" &&
    typeof event.id === "string" && event.id.trim() !== "" &&
    eventFields.every((field) => typeof event[field] === "string") &&
    isEventTimestamp(event.createdAt) && isEventTimestamp(event.updatedAt) &&
    validateEvent(event) === null;
}

const eventStore = {
  load() {
    let raw;
    try {
      raw = localStorage.getItem(eventStorageKey);
    } catch {
      return { error: "このブラウザの保存領域を読み込めません。ブラウザの設定を確認してください。" };
    }

    try {
      // 空の保存領域と壊れたデータを区別し、壊れたデータは保存領域に残す。
      const events = raw === null ? [] : JSON.parse(raw);
      if (!Array.isArray(events) || !events.every(isStoredEvent) ||
          new Set(events.map((event) => event.id)).size !== events.length) {
        throw new Error("Invalid event data");
      }
      return { events, raw };
    } catch {
      return { error: "保存済みの予定を読み込めません。元のデータは保持されています。" };
    }
  },

  save(events, snapshot) {
    if (snapshot.error) {
      return { error: "保存領域を読み込めなかったため、予定を変更できません。" };
    }

    try {
      // 読み込み後に別のタブなどで保存内容が変わっていれば、上書きを避ける。
      if (localStorage.getItem(eventStorageKey) !== snapshot.raw) {
        return { error: "保存済みの予定が変更されました。ページを再読み込みしてください。" };
      }
      const raw = JSON.stringify(events);
      localStorage.setItem(eventStorageKey, raw);
      return { events, raw };
    } catch {
      return { error: "予定の変更を保存できませんでした。ブラウザの保存設定や空き容量を確認してください。" };
    }
  },
};
