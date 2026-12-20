import "./styles.css";
import { local } from "../lib/api";
export const metadata = {
  title: "Scrumik — Planning Poker",
  description: "Командне оцінювання задач з прихованими голосами.",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="uk">
      <body>
        <header>
          <a href="/" className="brand">
            <i>✦</i>Scrumik
          </a>
          <a className="history-link" href="/rooms">
            Мої кімнати
          </a>
        </header>
        {children}
        {local && (
          <footer className="text-center pb-5">
            <small>Локальна сесія · дані тимчасові</small>
          </footer>
        )}
      </body>
    </html>
  );
}
