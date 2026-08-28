import AuthForm from "@/components/AuthForm";

export default function SignupPage() {
  return (
    <div className="shell" style={{ maxWidth: 460, paddingTop: 72, paddingBottom: 80 }}>
      <h1 className="serif" style={{ fontSize: 44, lineHeight: 1.06, margin: "0 0 10px" }}>
        Make an account
      </h1>
      <p style={{ fontSize: 15.5, color: "var(--muted)", lineHeight: 1.6, margin: "0 0 30px" }}>
        So your saved places and preferences follow you between devices. Eight taps after this
        and Vantage can start guessing well.
      </p>
      <AuthForm mode="signup" />
    </div>
  );
}
