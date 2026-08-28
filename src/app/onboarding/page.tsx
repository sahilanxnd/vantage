import Onboarding from "@/components/Onboarding";

export default function OnboardingPage() {
  return (
    <div className="shell" style={{ paddingTop: 56, paddingBottom: 80 }}>
      <h1 className="serif" style={{ fontSize: 46, lineHeight: 1.05, margin: "0 0 10px", letterSpacing: "-0.6px" }}>
        Eight taps and we can start guessing well.
      </h1>
      <p style={{ fontSize: 16, color: "var(--muted)", maxWidth: 640, lineHeight: 1.55, margin: "0 0 34px" }}>
        None of this is locked in. Vantage keeps learning from what you actually save and go to —
        this is just so your first night isn&rsquo;t a shot in the dark.
      </p>
      <Onboarding />
    </div>
  );
}
