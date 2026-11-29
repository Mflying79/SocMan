import Shell from "@/components/Shell";
import PostForm from "@/components/PostForm";
import { requireUser } from "@/lib/auth";

export default async function NewPost({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const user = await requireUser();
  const { date } = await searchParams;
  // Coming from the calendar: default to 10:00 on that day.
  const scheduledAt = date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? `${date}T10:00` : "";
  return (
    <Shell user={user}>
      <h1>New post</h1>
      <PostForm
        defaultLead={user.reminderLeadMinutes}
        initial={{ title: "", description: "", instagramCaption: "", xText: "", tags: "", scheduledAt, remindMinutes: null, mediaPath: "", mediaName: "", mediaSize: null }}
      />
    </Shell>
  );
}
