/** Mounted again on every page: the new one fades in where the old one was. */
export default function AppTemplate({ children }: { children: React.ReactNode }) {
  return <div className="page-arrives">{children}</div>;
}
