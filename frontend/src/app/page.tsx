import { SessionGate } from "@/components/auth/session-gate";

export default function Home() {
  return <SessionGate entry />;
}
