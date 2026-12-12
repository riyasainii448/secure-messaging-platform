import { LoginForm } from "@/components/auth/login-form";
import { SessionGate } from "@/components/auth/session-gate";
export default function LoginPage() { return <SessionGate><LoginForm /></SessionGate>; }
