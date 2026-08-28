import AskAgent from "@/components/AskAgent";

export const dynamic = "force-dynamic";

export default function AskPage() {
  return (
    <div className="shell" style={{ maxWidth: 760, paddingTop: 52, paddingBottom: 90 }}>
      <span className="label">Ask</span>
      <h1 className="serif" style={{ fontSize: 44, lineHeight: 1.05, margin: "8px 0 10px", letterSpacing: "-0.5px" }}>
        Say it however you&rsquo;d say it to a friend.
      </h1>
      <p style={{ fontSize: 15.5, color: "var(--muted)", lineHeight: 1.6, margin: "0 0 30px" }}>
        Ask for several things at once. Follow-on questions work too &mdash; &ldquo;and a liquor
        store within a mile of it&rdquo; means it has to find the bar first, then search around it.
      </p>
      <AskAgent />
    </div>
  );
}
