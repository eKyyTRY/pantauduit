"use client";

import { useParams } from "next/navigation";
import { AssistantWorkspace } from "@/components/app/assistant-workspace";

export default function AssistantConversationPage() {
  const params = useParams<{ conversationId: string }>();
  const id =
    typeof params.conversationId === "string"
      ? params.conversationId
      : params.conversationId?.[0] ?? "";
  return <AssistantWorkspace conversationId={id} />;
}
