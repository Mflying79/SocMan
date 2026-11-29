import AuthForm from "@/components/AuthForm";
import { signUp } from "@/app/actions";

export default function SignupPage() {
  return <AuthForm mode="signup" action={signUp} />;
}
