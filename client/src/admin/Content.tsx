import { useState } from "react";
import { api } from "../lib/api";
import type { Booking, Site } from "../lib/types";
import { ACTIVE, resizeImage, today } from "../lib/util";
import { Check, Field, useAdmin } from "./context";
import { PageHead } from "./PageHead";

/* ===== Сауны и цены ===== */
export function Rooms() {
  const { draft, update, bookings, toast } = useAdmin();
  const [urls, setUrls] = useState<Record<number, string>>({});
  const [uploading, setUploading] = useState<number | null>(null);

  const add = () => update(d => { d.rooms.push({ id: "r" + Date.now().toString(36), name: "Новая сауна", desc: "", price: 8000, max: 6, amenities: [], photos: [], tone: "wood", active: false }); }, true);
  const remove = (i: number) => {
    const r = draft.rooms[i];
    if (draft.rooms.length === 1) return toast("Должна остаться хотя бы одна сауна", true);
    const n = bookings.filter(b => b.room === r.id && b.date >= today() && ACTIVE.includes(b.status)).length;
    if (!confirm(n ? `У «${r.name}» есть ${n} предстоящих броней. Лучше скрыть сауну галочкой. Всё равно удалить?` : `Удалить «${r.name}»?`)) return;
    update(d => { d.rooms.splice(i, 1); }, true);
  };
  const upload = async (i: number, files: FileList | null) => {
    if (!files?.length) return;
    setUploading(i);
    try {
      const added: string[] = [];
      for (const file of Array.from(files)) added.push((await api.upload(await resizeImage(file))).url);
      update(d => { d.rooms[i].photos.push(...added); }, true);
      toast("Фото загружены. Нажмите «Сохранить изменения», чтобы они появились на сайте.");
    } catch (e) { toast((e as Error).message, true); }
    setUploading(null);
  };
  const addUrl = (i: number) => {
    const v = (urls[i] || "").trim();
    if (!/^https?:\/\//.test(v)) return toast("Ссылка должна начинаться с https://", true);
    update(d => { d.rooms[i].photos.push(v); }, true);
    setUrls({ ...urls, [i]: "" });
  };
  const movePhoto = (i: number, j: number, to: number) => update(d => { const p = d.rooms[i].photos; [p[j], p[to]] = [p[to], p[j]]; }, true);

  return (
    <>
      <PageHead title="Сауны и цены" content><button className="btn btn-ghost" type="button" onClick={add}>Добавить сауну</button></PageHead>
      <div className="view">
        {draft.rooms.map((r, i) => (
          <div className="panel" key={r.id}>
            <h2>{r.name || "Без названия"} {!r.active && <small>скрыта на сайте</small>}</h2>
            <div className="grid3">
              <Field label="Название" path={`rooms.${i}.name`} />
              <Field label="Цена за час, ₸" path={`rooms.${i}.price`} kind="num" />
              <Field label="Максимум гостей" path={`rooms.${i}.max`} kind="num" />
            </div>
            <Field label="Описание" path={`rooms.${i}.desc`} rows={2} />
            <Field label="Что есть в сауне" path={`rooms.${i}.amenities`} kind="list" hint="Через запятую: Парная, Купель, Караоке" />
            <div className="grid2">
              <Field label="Заставка, если нет фото" path={`rooms.${i}.tone`} options={[["wood", "Тёплая (дерево)"], ["water", "Холодная (вода)"]]} />
              <div style={{ paddingTop: 26 }}><Check label="Показывать на сайте и принимать брони" path={`rooms.${i}.active`} /></div>
            </div>
            <span className="f"><span>Фотографии (первая — главная)</span></span>
            <div className="photos">
              {r.photos.length ? r.photos.map((p, j) => (
                <div className="photo" key={p + j}>
                  <img src={p} alt={`Фото ${j + 1}`} />
                  <div className="acts">
                    <button className="icon-btn" type="button" aria-label="Сдвинуть влево" disabled={j === 0} onClick={() => movePhoto(i, j, j - 1)}>‹</button>
                    <button className="icon-btn" type="button" aria-label="Сдвинуть вправо" disabled={j === r.photos.length - 1} onClick={() => movePhoto(i, j, j + 1)}>›</button>
                    <button className="btn btn-danger btn-sm" type="button" onClick={() => update(d => { d.rooms[i].photos.splice(j, 1); }, true)}>Удалить</button>
                  </div>
                </div>
              )) : <span className="muted">Фото пока нет — на сайте показывается заставка.</span>}
            </div>
            <div className="upload">
              <label className="btn btn-ghost">
                {uploading === i ? "Загружаем…" : "Загрузить фото"}
                <input type="file" accept="image/jpeg,image/png,image/webp" multiple hidden onChange={e => upload(i, e.target.files)} />
              </label>
              <input type="url" placeholder="или вставьте ссылку на фото" aria-label="Ссылка на фото" value={urls[i] || ""} onChange={e => setUrls({ ...urls, [i]: e.target.value })} />
              <button className="btn btn-ghost" type="button" onClick={() => addUrl(i)}>Добавить</button>
            </div>
            <div style={{ marginTop: 16, textAlign: "right" }}><button className="btn btn-danger" type="button" onClick={() => remove(i)}>Удалить сауну</button></div>
          </div>
        ))}
      </div>
    </>
  );
}

/* ===== Доп. услуги ===== */
export function Extras() {
  const { draft, update } = useAdmin();
  return (
    <>
      <PageHead title="Доп. услуги" content>
        <button className="btn btn-ghost" type="button" onClick={() => update(d => { d.extras.push({ id: "e" + Date.now().toString(36), name: "Новая услуга", note: "", price: 1000, active: true }); }, true)}>Добавить услугу</button>
      </PageHead>
      <div className="view">
        <div className="panel">
          <h2>Услуги, которые гость может добавить к брони</h2>
          {draft.extras.length ? draft.extras.map((e, i) => (
            <div className="item" key={e.id}>
              <div className="row-fields" style={{ gridTemplateColumns: "1.2fr 1.5fr 140px auto auto" }}>
                <Field label="Название" path={`extras.${i}.name`} />
                <Field label="Пояснение" path={`extras.${i}.note`} />
                <Field label="Цена, ₸" path={`extras.${i}.price`} kind="num" />
                <div><Check label="Показывать" path={`extras.${i}.active`} /></div>
                <div style={{ marginBottom: 12 }}><button className="btn btn-danger" type="button" onClick={() => update(d => { d.extras.splice(i, 1); }, true)}>Удалить</button></div>
              </div>
            </div>
          )) : <div className="empty">Услуг нет. Добавьте первую.</div>}
        </div>
      </div>
    </>
  );
}

/* ===== Отзывы ===== */
export function Reviews() {
  const { draft, update } = useAdmin();
  return (
    <>
      <PageHead title="Отзывы" content>
        <button className="btn btn-ghost" type="button" onClick={() => update(d => { d.reviews.push({ name: "", rating: 5, text: "" }); }, true)}>Добавить отзыв</button>
      </PageHead>
      <div className="view">
        <div className="panel">
          <h2>Рейтинг <small>оставьте 0, чтобы не показывать</small></h2>
          <div className="grid3">
            <Field label="Средняя оценка" path="brand.rating" kind="num" decimal max={5} hint="Например, 4.8 — как в 2ГИС" />
            <Field label="Количество оценок" path="brand.ratingCount" kind="num" />
          </div>
        </div>
        <div className="panel">
          <h2>Отзывы на сайте <small>переносите настоящие отзывы гостей, например из 2ГИС</small></h2>
          {draft.reviews.length ? draft.reviews.map((_, i) => (
            <div className="item" key={i}>
              <div className="row-fields" style={{ gridTemplateColumns: "1fr 160px auto" }}>
                <Field label="Имя" path={`reviews.${i}.name`} />
                <Field label="Оценка" path={`reviews.${i}.rating`} kind="num" options={[[5, "5 звёзд"], [4, "4 звезды"], [3, "3 звезды"], [2, "2 звезды"], [1, "1 звезда"]]} />
                <div style={{ marginBottom: 12 }}><button className="btn btn-danger" type="button" onClick={() => update(d => { d.reviews.splice(i, 1); }, true)}>Удалить</button></div>
              </div>
              <Field label="Текст отзыва" path={`reviews.${i}.text`} rows={2} />
            </div>
          )) : <div className="empty">Отзывов нет — блок отзывов на сайте скрыт.</div>}
        </div>
      </div>
    </>
  );
}

/* ===== Тексты и контакты ===== */
export function Settings() {
  const { site, bookings, reload, toast } = useAdmin();

  const backup = () => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([JSON.stringify({ site, bookings }, null, 2)], { type: "application/json" }));
    a.download = `parmelnitsa-backup-${today()}.json`; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  const restore = async (file?: File) => {
    if (!file) return;
    try {
      const data = JSON.parse(await file.text()) as { site?: Site; bookings?: Booking[] };
      if (!data.site?.rooms) throw new Error("в файле нет данных сайта");
      if (!confirm("Заменить тексты и цены данными из файла? Брони из файла, которых нет в базе, будут добавлены.")) return;
      await api.saveSite(data.site);
      let added = 0;
      for (const b of data.bookings || []) {
        if (bookings.some(x => x.id === b.id)) continue;
        try { const { id: _id, created_at: _c, ...rec } = b; await api.createBooking(rec); added++; } catch { /* пересечение — пропускаем */ }
      }
      await reload();
      toast(`Восстановлено. Добавлено броней: ${added}. Страница обновится.`);
      setTimeout(() => location.reload(), 1500);
    } catch (e) { toast("Не удалось восстановить: " + (e as Error).message, true); }
  };

  return (
    <>
      <PageHead title="Тексты и контакты" content />
      <div className="view">
        <div className="panel">
          <h2>Контакты</h2>
          <div className="grid3">
            <Field label="Название заведения" path="brand.name" />
            <Field label="Город" path="brand.city" />
            <Field label="Адрес" path="brand.address" />
            <Field label="Телефон для звонков" path="brand.phone" />
            <Field label="WhatsApp для заявок" path="brand.whatsapp" hint="Сюда приходят заявки. Формат: 77011234567" />
            <Field label="Instagram" path="brand.instagram" placeholder="@parmelnitsa" />
          </div>
          <div className="grid2">
            <Field label="Режим работы" path="brand.hours" />
            <Field label="Адрес для карты" path="brand.mapQuery" hint="Как искать на Яндекс Картах и в 2ГИС" />
          </div>
        </div>
        <div className="panel">
          <h2>Главный экран</h2>
          <Field label="Заголовок" path="hero.title" />
          <Field label="Подзаголовок" path="hero.subtitle" rows={2} />
        </div>
        <div className="panel">
          <h2>Блок «О нас»</h2>
          <Field label="Заголовок" path="about.title" />
          <Field label="Текст" path="about.text" rows={4} hint="Пустая строка — новый абзац" />
          <div className="grid3">
            {[0, 1, 2].map(i => (
              <div key={i}>
                <Field label={`Преимущество ${i + 1}`} path={`about.features.${i}.title`} />
                <Field label="Пояснение" path={`about.features.${i}.text`} rows={2} />
              </div>
            ))}
          </div>
        </div>
        <div className="panel">
          <h2>Бронирование</h2>
          <div className="grid2">
            <Field label="На сколько дней вперёд можно бронировать" path="booking.daysAhead" kind="num" max={90} />
            <Field label="Варианты длительности, часов" path="booking.durations" kind="numlist" hint="Через запятую: 2, 3, 4, 5, 6" />
          </div>
          <Check label="После заявки открывать у гостя WhatsApp с готовым сообщением администратору" path="booking.whatsappOnSubmit" />
        </div>
        <div className="panel">
          <h2>Резервная копия</h2>
          <p className="muted" style={{ marginBottom: 12 }}>Скачайте все тексты, цены и брони одним файлом или восстановите их из файла.</p>
          <div className="upload">
            <button className="btn btn-ghost" type="button" onClick={backup}>Скачать копию</button>
            <label className="btn btn-ghost">Восстановить из файла<input type="file" accept="application/json,.json" hidden onChange={e => restore(e.target.files?.[0])} /></label>
          </div>
        </div>
      </div>
    </>
  );
}

