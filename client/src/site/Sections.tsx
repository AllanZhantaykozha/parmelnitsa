import { useState } from "react";
import type { Busy, Room, Site } from "../lib/types";
import { MONF, busyHours, dayNum, money, normPhone, nowAbs, pad, today, waLink } from "../lib/util";
import { Icon, Star, featureIcons } from "./icons";

/* ===== Первый экран с живым расписанием ===== */
export function Hero({ site, rooms, busy, onPick }: { site: Site; rooms: Room[]; busy: Busy[]; onPick: (room: string, h: number) => void }) {
  const b = site.brand, d = new Date(), now = nowAbs(), base = dayNum(today()) * 24;
  const minPrice = rooms.length ? Math.min(...rooms.map(r => r.price)) : 0;
  return (
    <section className="hero">
      <div className="container">
        <h1>{site.hero.title}</h1>
        <div className="hero-row">
          <p className="hero-sub">{site.hero.subtitle}</p>
          <ul className="hero-facts">
            {b.rating > 0 && <li><Star /><b>{b.rating}</b> · {b.ratingCount} оценок</li>}
            <li><Icon name="clock" />{b.hours.split(",")[0]}</li>
            {minPrice > 0 && <li>от <b>{money(minPrice)}</b>/час</li>}
          </ul>
        </div>

        <div className="live" aria-labelledby="liveTitle">
          <div className="live-head">
            <h2 id="liveTitle">Свободное время сегодня, {d.getDate()} {MONF[d.getMonth()]}</h2>
            <div className="live-legend"><span className="lg free" />свободно <span className="lg busy" />занято</div>
          </div>
          {rooms.map(r => {
            const set = busyHours(busy, r.id);
            let until = now; while (set.has(until)) until++;
            return (
              <div className="lrow" key={r.id}>
                <div className="lname">
                  <b>{r.name}</b>
                  {set.has(now) ? <small>Занята до {pad(until % 24)}:00</small> : <small className="now-free">Свободна сейчас</small>}
                </div>
                <div className="tl">
                  {Array.from({ length: 24 }, (_, h) => {
                    const a = base + h, past = a < now, taken = set.has(a);
                    const cls = (past ? "past" : taken ? "busy" : "") + (a === now ? " now" : "");
                    return <button key={h} type="button" className={cls} disabled={past || taken || a === now}
                      title={`${pad(h)}:00`} aria-label={`${r.name}, ${pad(h)}:00 — ${past ? "прошло" : taken ? "занято" : "свободно"}`}
                      onClick={() => onPick(r.id, h)}><span>{h}</span></button>;
                  })}
                </div>
              </div>
            );
          })}
          <div className="axis" aria-hidden="true">{["00", "03", "06", "09", "12", "15", "18", "21", "24"].map(x => <span key={x}>{x}</span>)}</div>
          <p className="live-hint">Нажмите на свободный час, чтобы начать бронирование с этого времени.</p>
        </div>
      </div>
    </section>
  );
}

/* ===== Сауны ===== */
function Gallery({ room }: { room: Room }) {
  const [i, setI] = useState(0);
  const photos = room.photos || [];
  return (
    <div className="gal">
      {photos[i]
        ? <img src={photos[i]} alt={room.name} loading="lazy" />
        : <div className={"ph " + (room.tone === "water" ? "water" : "wood")}><Icon name={room.tone === "water" ? "water" : "wood"} /></div>}
      {photos.length > 1 && (
        <div className="thumbs">
          {photos.map((p, j) => (
            <button key={p + j} type="button" className={j === i ? "on" : ""} onClick={() => setI(j)} aria-label={`Фото ${j + 1}`}>
              <img src={p} alt="" loading="lazy" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
export function Rooms({ rooms, onBook }: { rooms: Room[]; onBook: (id: string) => void }) {
  return (
    <section className="block" id="rooms">
      <div className="container">
        <h2 className="h2">{rooms.length === 1 ? "Наша сауна" : "Наши сауны"}</h2>
        <div className="rooms">
          {rooms.map(r => (
            <article className="room" key={r.id}>
              <Gallery room={r} />
              <div className="room-b">
                <div className="room-t"><h3>{r.name}</h3><span className="price">{money(r.price)} <small>/ час</small></span></div>
                <p>{r.desc} До {r.max} гостей.</p>
                <ul className="amen">{(r.amenities || []).map(a => <li key={a}>{a}</li>)}</ul>
                <button className="btn btn-main" type="button" onClick={() => onBook(r.id)}>Выбрать время</button>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ===== О нас ===== */
export function About({ site }: { site: Site }) {
  const a = site.about;
  return (
    <section className="block about" id="about">
      <div className="container about-in">
        <div>
          <h2 className="h2">{a.title}</h2>
          <div className="about-text">{String(a.text || "").split(/\n+/).filter(Boolean).map((p, i) => <p key={i}>{p}</p>)}</div>
        </div>
        <ul className="features">
          {(a.features || []).filter(f => f.title).map((f, i) => (
            <li key={i}><Icon name={featureIcons[i % 3]} /><div><b>{f.title}</b><span>{f.text}</span></div></li>
          ))}
        </ul>
      </div>
    </section>
  );
}

/* ===== Отзывы ===== */
export function Reviews({ site }: { site: Site }) {
  if (!site.reviews.length) return null;
  const b = site.brand;
  return (
    <section className="block reviews" id="reviews">
      <div className="container">
        <div className="rev-head">
          <h2 className="h2">Отзывы гостей</h2>
          {b.rating > 0 && <p className="rating"><b>{b.rating}</b> из 5 · {b.ratingCount} оценок в 2ГИС</p>}
        </div>
        <div className="rev-list">
          {site.reviews.map((r, i) => (
            <figure className="rev" key={i}>
              <div className="stars" aria-label={`Оценка ${r.rating} из 5`}>{"★".repeat(r.rating)}{"☆".repeat(5 - r.rating)}</div>
              <p>{r.text}</p>
              <b>{r.name}</b>
            </figure>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ===== Контакты ===== */
export function Contacts({ site }: { site: Site }) {
  const b = site.brand, q = b.mapQuery || `${b.city}, ${b.address}`;
  const ig = b.instagram.replace(/^@/, "");
  return (
    <section className="block contacts" id="contacts">
      <div className="container contacts-in">
        <div>
          <h2 className="h2">Как нас найти</h2>
          <dl className="cdl">
            <dt>Адрес</dt><dd>{b.city}, {b.address}</dd>
            <dt>Телефон</dt><dd><a href={"tel:+" + normPhone(b.phone)}>{b.phone}</a></dd>
            <dt>Режим</dt><dd>{b.hours}</dd>
            {ig && <><dt>Instagram</dt><dd><a href={`https://instagram.com/${ig}`} target="_blank" rel="noopener">@{ig}</a></dd></>}
          </dl>
          <div className="c-btns">
            <a className="btn btn-main" href={waLink(b.whatsapp, "Здравствуйте! Вопрос по бронированию сауны.")} target="_blank" rel="noopener">Написать в WhatsApp</a>
            <a className="btn btn-ghost" href={"tel:+" + normPhone(b.phone)}>Позвонить</a>
            <a className="btn btn-ghost" href={"https://2gis.kz/search/" + encodeURIComponent(q)} target="_blank" rel="noopener">Маршрут в 2ГИС</a>
          </div>
        </div>
        <div className="map">
          <iframe title="Карта" loading="lazy" referrerPolicy="no-referrer-when-downgrade"
            src={"https://yandex.ru/map-widget/v1/?text=" + encodeURIComponent(q) + "&z=16"} />
        </div>
      </div>
    </section>
  );
}
