import { RegisterForm } from "@/components/auth/register-form";
import { SessionGate } from "@/components/auth/session-gate";
export default function RegisterPage() { return <SessionGate><RegisterForm /></SessionGate>; }
