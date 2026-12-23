import { ArrowUpRight, Download } from "lucide-react";
import { explorer, short } from "../../lib/presentation";
export const metadata = {
  title: "OrbitClear · Product walkthrough",
  description:
    "Watch two independent assignments settle on Stellar Testnet. English narration and captions, 2 minutes 30 seconds.",
};
const receipts = [
  {
    title: "Batch funded",
    value: "10 XLM",
    hash: "8eb4204fe38de137f1a9e5cf4e6696f03a677c245cdbe32d9626a249ae53d772",
  },
  {
    title: "Worker paid",
    value: "5 XLM",
    hash: "e1e466f022ad7fcccbeabccb5eed37046692bbf467f818dc5e10aec65ea42b93",
  },
  {
    title: "Client refunded",
    value: "5 XLM",
    hash: "d763e08e13524be1c95ad2b9735ef1a19621aee3b01fa226d4a03afd592af96e",
  },
];
export default function Walkthrough() {
  return (
    <main className="film">
      <div className="between">
        <a className="brand" href="/">
          <img width="40" height="40" src="/logo.svg" alt="" />
          OrbitClear
        </a>
        <a href="/">
          Open workspace <ArrowUpRight />
        </a>
      </div>
      <video
        aria-label="OrbitClear English walkthrough"
        controls
        playsInline
        preload="metadata"
        poster="/film/cover.png"
        width="1920"
        height="1080"
        src="/film/orbitclear.mp4"
      >
        <track
          kind="subtitles"
          srcLang="en"
          label="English"
          src="/film/en.vtt"
        />
      </video>
      <div className="between">
        <h1>From escrow to payday</h1>
        <a href="/film/orbitclear.mp4" download="OrbitClear.mp4">
          <Download /> MP4
        </a>
      </div>
      <p>English · 2 min 30 sec · Stellar Testnet</p>
      <div className="filmReceipts">
        {receipts.map((r) => (
          <a
            href={explorer(r.hash)}
            key={r.hash}
            target="_blank"
            rel="noreferrer"
            className="panel"
          >
            <span>{r.title}</span>
            <strong>{r.value}</strong>
            <code>
              {short(r.hash)} <ArrowUpRight />
            </code>
          </a>
        ))}
      </div>
      <p>
        Captured from the application using live Testnet transactions.
        Confirmation waits and the one-minute deadline are shortened in the
        edit. Narration is AI-generated.{" "}
        <a href="/film/en.vtt" download>
          English captions
        </a>
      </p>
    </main>
  );
}
