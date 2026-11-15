import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { format } from 'date-fns';
import toast from 'react-hot-toast';
import { Loader2, MessageSquare } from 'lucide-react';
import WorkerNavbar from '../../components/Navbar/WorkerNavbar';
import DashboardSidebar from '../../components/workerDashboard/components/DashboardSidebar/DashboardSidebar';
import { Button } from '../../components/ui/button/button';
import { Input } from '../../components/ui/input/input';
import { listConversations, listMessages, sendMessage } from '../../api/clientMessages';
import { formatApiError } from '../../utils/errorFormatter';

/**
 * Worker inbox for conversations where workerUserId is this user.
 */
export default function WorkerMessages() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [selectedId, setSelectedId] = useState(null);
  const [reply, setReply] = useState('');

  useEffect(() => {
    document.title = 'Messages | Worker';
  }, []);

  const listQuery = useQuery({
    queryKey: ['worker-messages', 'conversations'],
    queryFn: async () => {
      const res = await listConversations();
      if (!res.success) throw new Error(res.message || 'Failed to load');
      return res.data;
    },
    staleTime: 30_000,
  });

  const conversations = listQuery.data?.conversations || [];

  useEffect(() => {
    if (!selectedId && conversations[0]?._id) setSelectedId(conversations[0]._id);
  }, [conversations, selectedId]);

  const threadQuery = useQuery({
    queryKey: ['worker-messages', 'thread', selectedId],
    enabled: Boolean(selectedId),
    queryFn: async () => {
      const res = await listMessages(selectedId);
      if (!res.success) throw new Error(res.message || 'Failed to load messages');
      return res.data;
    },
  });

  const sendMutation = useMutation({
    mutationFn: ({ id, body }) => sendMessage(id, body),
    onSuccess: () => {
      setReply('');
      queryClient.invalidateQueries({ queryKey: ['worker-messages'] });
    },
    onError: (error) => toast.error(formatApiError(error)),
  });

  const messages = threadQuery.data?.messages || [];
  const active = conversations.find((c) => c._id === selectedId);
  const clientLabel = (row) => {
    const u = row?.clientUserId;
    if (!u) return 'Client';
    return [u.firstName, u.lastName].filter(Boolean).join(' ') || u.email || 'Client';
  };

  return (
    <>
      <WorkerNavbar />
      <div className="flex h-dvh flex-col overflow-hidden bg-bg-secondary pt-[84px] min-[769px]:pt-[70px]">
        <DashboardSidebar navigate={navigate} />
        <main className="ml-[72px] flex min-h-0 w-[calc(100%-72px)] flex-1 flex-col overflow-hidden px-4 pb-4 pt-6 transition-[margin,width] duration-200 ease-out min-[900px]:ml-[var(--admin-sidebar-width,280px)] min-[900px]:w-[calc(100%-var(--admin-sidebar-width,280px))]">
          <header className="mb-4 shrink-0">
            <h1 className="text-display-xs font-semibold text-fg-primary">Messages</h1>
            <p className="mt-1 max-w-2xl text-body-sm text-fg-secondary">
              Conversations assigned to you by clients. Reply here to keep session coordination in one place.
            </p>
          </header>

          <div className="grid min-h-0 flex-1 gap-4 lg:grid-cols-[minmax(16rem,22rem)_minmax(0,1fr)]">
            <aside className="flex min-h-0 flex-col overflow-hidden rounded-sm border border-border-default bg-bg-elevated">
              <p className="border-b border-border-default px-4 py-3 text-body-sm font-medium text-fg-secondary">
                Inbox
              </p>
              <div className="min-h-0 flex-1 overflow-y-auto">
                {listQuery.isLoading ? (
                  <p className="flex items-center gap-2 px-4 py-6 text-body-sm text-fg-secondary">
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                    Loading…
                  </p>
                ) : conversations.length === 0 ? (
                  <p className="px-4 py-6 text-body-sm text-fg-secondary">
                    No assigned conversations yet. Clients can start a thread and attach your worker account.
                  </p>
                ) : (
                  <ul>
                    {conversations.map((row) => (
                      <li key={row._id}>
                        <button
                          type="button"
                          className={[
                            'flex w-full cursor-pointer flex-col gap-1 border-b border-border-default px-4 py-3 text-left',
                            row._id === selectedId ? 'bg-bg-brand-subtle' : 'hover:bg-bg-secondary',
                          ].join(' ')}
                          onClick={() => setSelectedId(row._id)}
                        >
                          <span className="text-body-md font-medium text-fg-primary">
                            {row.subject || 'Conversation'}
                          </span>
                          <span className="text-body-sm text-fg-secondary">{clientLabel(row)}</span>
                          <span className="line-clamp-2 text-body-sm text-fg-tertiary">
                            {row.lastMessagePreview || 'No messages'}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </aside>

            <section className="flex min-h-0 flex-col overflow-hidden rounded-sm border border-border-default bg-bg-elevated">
              {!selectedId ? (
                <div className="flex flex-1 flex-col items-center justify-center gap-2 px-6 text-center">
                  <MessageSquare className="h-8 w-8 text-fg-tertiary" aria-hidden />
                  <p className="text-body-md text-fg-primary">Select a conversation</p>
                </div>
              ) : (
                <>
                  <header className="border-b border-border-default px-4 py-3">
                    <h2 className="text-body-md font-medium text-fg-primary">
                      {active?.subject || 'Conversation'}
                    </h2>
                    <p className="text-body-sm text-fg-secondary">{clientLabel(active)}</p>
                  </header>
                  <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-4">
                    {threadQuery.isLoading ? (
                      <p className="inline-flex items-center gap-2 text-body-sm text-fg-secondary">
                        <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                        Loading…
                      </p>
                    ) : messages.length === 0 ? (
                      <p className="text-body-sm text-fg-secondary">No messages yet.</p>
                    ) : (
                      messages.map((msg) => (
                        <article
                          key={msg._id}
                          className="rounded-sm border border-border-default bg-bg-secondary px-3 py-2.5"
                        >
                          <div className="flex flex-wrap items-baseline justify-between gap-2">
                            <p className="text-body-sm font-medium text-fg-primary">
                              {[msg.senderId?.firstName, msg.senderId?.lastName].filter(Boolean).join(' ')
                                || msg.senderId?.email
                                || 'User'}
                            </p>
                            <p className="tabular-nums text-body-sm text-fg-tertiary">
                              {msg.createdAt ? format(new Date(msg.createdAt), 'd MMM · HH:mm') : ''}
                            </p>
                          </div>
                          <p className="mt-1 whitespace-pre-wrap text-body-md text-fg-primary">{msg.body}</p>
                        </article>
                      ))
                    )}
                  </div>
                  <form
                    className="flex gap-2 border-t border-border-default p-3"
                    onSubmit={(event) => {
                      event.preventDefault();
                      if (!reply.trim()) return;
                      sendMutation.mutate({ id: selectedId, body: reply.trim() });
                    }}
                  >
                    <Input
                      size="md"
                      value={reply}
                      onChange={(event) => setReply(event.target.value)}
                      placeholder="Write a reply…"
                      className="flex-1 bg-bg-secondary focus-within:bg-bg-primary"
                    />
                    <Button
                      type="submit"
                      variant="primary"
                      size="md"
                      className="cursor-pointer"
                      loading={sendMutation.isPending}
                      disabled={!reply.trim()}
                    >
                      Send
                    </Button>
                  </form>
                </>
              )}
            </section>
          </div>
        </main>
      </div>
    </>
  );
}
