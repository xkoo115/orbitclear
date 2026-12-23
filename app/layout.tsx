import "@fontsource-variable/inter/index.css";
import "./style.css";
export const metadata = {
  title: "OrbitClear · Stellar Escrow",
  description:
    "A Stellar Testnet workspace for crowdsourcing, sponsored payouts and timed escrow.",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
