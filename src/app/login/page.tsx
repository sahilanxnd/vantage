import AuthForm from "@/components/AuthForm";

export default function LoginPage() {
  return (
    <div className="shell" style={{ maxWidth: 460, paddingTop: 72, paddingBottom: 80 }}>
      <h1 className="serif" style={{ fontSize: 44, lineHeight: 1.06, margin: "0 0 10px" }}>
        Welcome back
      </h1>
      <p style={{ fontSize: 15.5, color: "var(--muted)", lineHeight: 1.6, margin: "0 0 30px" }}>
        Pick up where you left off.
      </p>
      <AuthForm mode="login" />
    </div>
  );
}
