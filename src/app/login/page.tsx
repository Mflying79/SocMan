import AuthForm from "@/components/AuthForm";
import { signIn } from "@/app/actions";

export default function LoginPage() {
  return <AuthForm mode="login" action={signIn} />;
}
