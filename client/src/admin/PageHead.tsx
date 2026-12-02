import { useEffect, useState, type ReactNode } from "react";
import { useAdmin } from "./context";

/* Заголовок страницы с кнопками и панелью сохранения */
export function PageHead({ title, content, children }: { title: string; content?: boolean; children?: ReactNode }) {
  const { dirty, save, discard } = useAdmin();
  const [saving, setSaving] = useState(false);
  useEffect(() => { document.title = `${title} — админ-панель`; }, [title]);
  return (
    <header className="top">
      <h1>{title}</h1>
      <div className="top-act">{children}</div>
      {(content || dirty) && (
        <div className={"save-zone" + (dirty ? " is-dirty" : "")}>
          {dirty && <span className="dirty">Есть несохранённые изменения</span>}
          {dirty && <button className="btn btn-ghost" type="button" onClick={discard}>Отменить</button>}
          <button className="btn btn-main" type="button" disabled={!dirty || saving}
            onClick={async () => { setSaving(true); await save(); setSaving(false); }}>Сохранить изменения</button>
        </div>
      )}
    </header>
  );
}
