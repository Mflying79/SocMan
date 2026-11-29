import Shell from "@/components/Shell";
import PostForm from "@/components/PostForm";
import { requireUser } from "@/lib/auth";

export default async function NewPost() {
  const user = await requireUser();
  return (
    <Shell user={user}>
      <h1>New post</h1>
      <PostForm initial={{ title: "", description: "", tags: "", scheduledAt: "", mediaPath: "", mediaName: "", mediaSize: null }} />
    </Shell>
  );
}
