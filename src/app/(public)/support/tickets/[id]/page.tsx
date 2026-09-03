import { TicketConversation } from "@/features/support/ticket-conversation";

export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6 lg:px-8">
      <TicketConversation ticketId={(await params).id} />
    </div>
  );
}
