const paths = {
  wood: <path d="M12 22c4 0 7-2.8 7-6.8 0-3.6-2.4-5.9-4.2-8.2-.4 2-1.4 3.3-2.6 3.9.3-3.3-1.1-6.4-4-8.9.2 3.6-1.6 5.6-3 7.6C4 11.3 5 13.6 5 15.2 5 19.2 8 22 12 22z" />,
  water: <><path d="M2 8c2 0 2-1.5 4-1.5S8 8 10 8s2-1.5 4-1.5S16 8 18 8s2-1.5 4-1.5" /><path d="M2 13c2 0 2-1.5 4-1.5s2 1.5 4 1.5 2-1.5 4-1.5 2 1.5 4 1.5 2-1.5 4-1.5" /><path d="M2 18c2 0 2-1.5 4-1.5s2 1.5 4 1.5 2-1.5 4-1.5 2 1.5 4 1.5 2-1.5 4-1.5" /></>,
  fire: <path d="M12 21c3.6 0 6-2.5 6-6 0-3.2-2-5.2-3.6-7.2-.4 1.8-1.2 2.9-2.3 3.4.3-2.9-1-5.6-3.5-7.8.2 3.1-1.4 4.9-2.6 6.6C5 11.4 6 13.5 6 15c0 3.5 2.4 6 6 6z" />,
  drop: <path d="M12 3s6 6.4 6 11a6 6 0 01-12 0c0-4.6 6-11 6-11z" />,
  table: <path d="M3 18h18M5 18V9h14v9M8 9V6h8v3" />,
  clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
  check: <path d="M5 12.5l4.5 4.5L19 7.5" />
};
export type IconName = keyof typeof paths;

export function Icon({ name, className }: { name: IconName; className?: string }) {
  return <svg className={className} viewBox="0 0 24 24" aria-hidden="true">{paths[name]}</svg>;
}
export function Star() {
  return <svg className="star" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.5l2.9 6.1 6.6.8-4.9 4.6 1.3 6.5L12 17.3l-5.9 3.2 1.3-6.5L2.5 9.4l6.6-.8z" /></svg>;
}
export const featureIcons: IconName[] = ["fire", "drop", "table"];
