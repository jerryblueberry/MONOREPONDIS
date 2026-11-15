import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { format } from 'date-fns';
import toast from 'react-hot-toast';
import { Loader2, MessageSquare, Plus } from 'lucide-react';
import ClientPage from '../../../components/ClientComponents/ClientPage';
import ClientBreadcrumb from '../../../components/ClientComponents/ClientBreadcrumb';
import { filterSelectClass } from '../../../components/admin/RecordCard';
import { Button } from '../../../components/ui/button/button';
import { FormDrawer } from '../../../components/ui/dialog';
import { Input } from '../../../components/ui/input/input';
import {
  createConversation,
  listConversations,
  listMessages,
  sendMessage,
} from '../../../api/clientMessages';
import { fetchMatchingWorkers } from '../../../api/matching';
import { formatApiError } from '../../../utils/errorFormatter';

/**
 * Client workforce messages — conversations + thread composer.
 */
export default function ClientMessages() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [selectedId, setSelectedId] = useState(null);
  const [composeOpen, setComposeOpen] = useState(false);
  const [subject, setSubject] = useState('');
  const [firstBody, setFirstBody] = useState('');
  const [workerUserId, setWorkerUserId] = useState('');
  const [reply, setReply] = useState('');

  useEffect(() => {
    document.title = 'Messages | Client';
  }, []);

  const listQuery = useQuery({
    queryKey: ['client-messages', 'conversations'],
    queryFn: async () => {
      const res = await listConversations();
      if (!res.success) throw new Error(res.message || 'Failed to load conversations');
      return res.data;
    },
    staleTime: 30_000,
  });

  const workersQuery = useQuery({
    queryKey: ['client-matching-workers', 'message-picker'],
    enabled: composeOpen,
    queryFn: async () => {
      const res = await fetchMatchingWorkers({ limit: 30, sortBy: 'relevance' });
      return res?.data?.workers || res?.workers || [];
    },
    staleTime: 60_000,
  });

  const conversations = listQuery.data?.conversations || [];
  const workers = workersQuery.data || [];

  useEffect(() => {
    if (!selectedId && conversations[0]?._id) {
      setSelectedId(conversations[0]._id);
    }
  }, [conversations, selectedId]);

  const threadQuery = useQuery({
    queryKey: ['client-messages', 'thread', selectedId],
    enabled: Boolean(selectedId),
    queryFn: async () => {
      const res = await listMessages(selectedId);
      if (!res.success) throw new Error(res.message || 'Failed to load messages');
      return res.data;
    },
    staleTime: 15_000,
  });

  const createMutation = useMutation({
    mutationFn: createConversation,
    onSuccess: (res) => {
      toast.success('Conversation started');
      queryClient.invalidateQueries({ queryKey: ['client-messages'] });
      setComposeOpen(false);
      setSubject('');
      setFirstBody('');
      setWorkerUserId('');
      if (res?.data?.conversation?._id) setSelectedId(res.data.conversation._id);
    },
    onError: (error) => toast.error(formatApiError(error)),
  });

  const sendMutation = useMutation({
    mutationFn: ({ id, body }) => sendMessage(id, body),
    onSuccess: () => {
      setReply('');
      queryClient.invalidateQueries({ queryKey: ['client-messages'] });
    },
    onError: (error) => toast.error(formatApiError(error)),
  });

  const messages = threadQuery.data?.messages || [];
  const active = conversations.find((c) => c._id === selectedId);

  return (
    <ClientPage mainClassName="overflow-hidden pb-4" contentClassName="min-h-0 flex-1 gap-0">
      <div className="flex min-h-0 flex-1 flex-col">
        <div className="shrink-0">
          <ClientBreadcrumb
            items={[
              { label: 'Dashboard', onClick: () => navigate('/client-dashboard') },
              { label: 'Workforce', onClick: () => navigate('/client/workforce/requests') },
              { label: 'Messages' },
            ]}
          />
          <header className="mt-6 mb-4 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h1 className="text-display-xs font-semibold text-fg-primary">Messages</h1>
              <p className="mt-1 max-w-2xl text-body-sm text-fg-secondary">
                Message support workers about jobs and sessions. Start a thread anytime — attach a
                worker later as matching grows.
              </p>
            </div>
            <Button
              type="button"
              variant="primary"
              size="md"
              className="cursor-pointer"
              onClick={() => setComposeOpen(true)}
            >
              <Plus className="h-4 w-4" aria-hidden />
              New conversation
            </Button>
          </header>
        </div>

        <div className="grid min-h-0 flex-1 gap-4 lg:grid-cols-[minmax(16rem,22rem)_minmax(0,1fr)]">
          <aside className="flex min-h-0 flex-col overflow-hidden rounded-sm border border-border-default bg-bg-elevated">
            <p className="border-b border-border-default px-4 py-3 text-body-sm font-medium text-fg-secondary">
              Conversations
            </p>
            <div className="min-h-0 flex-1 overflow-y-auto">
              {listQuery.isLoading ? (
                <p className="flex items-center gap-2 px-4 py-6 text-body-sm text-fg-secondary">
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                  Loading…
                </p>
              ) : listQuery.isError ? (
                <div className="px-4 py-6 text-body-sm text-fg-error">
                  {listQuery.error?.message || 'Could not load'}
                  <Button type="button" variant="secondary" size="sm" className="mt-2 cursor-pointer" onClick={() => listQuery.refetch()}>
                    Retry
                  </Button>
                </div>
              ) : conversations.length === 0 ? (
                <p className="px-4 py-6 text-body-sm text-fg-secondary">
                  No conversations yet. Start one to message a support worker.
                </p>
              ) : (
                <ul>
                  {conversations.map((row) => {
                    const selected = row._id === selectedId;
                    return (
                      <li key={row._id}>
                        <button
                          type="button"
                          className={[
                            'flex w-full cursor-pointer flex-col gap-1 border-b border-border-default px-4 py-3 text-left',
                            selected
                              ? 'bg-bg-brand-subtle'
                              : 'hover:bg-bg-secondary',
                          ].join(' ')}
                          onClick={() => setSelectedId(row._id)}
                        >
                          <span className="text-body-md font-medium text-fg-primary">
                            {row.subject || 'Conversation'}
                          </span>
                          <span className="line-clamp-2 text-body-sm text-fg-secondary">
                            {row.lastMessagePreview || 'No messages yet'}
                          </span>
                          <span className="tabular-nums text-body-sm text-fg-tertiary">
                            {row.lastMessageAt
                              ? format(new Date(row.lastMessageAt), 'd MMM · HH:mm')
                              : ''}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </aside>

          <section className="flex min-h-0 flex-col overflow-hidden rounded-sm border border-border-default bg-bg-elevated">
            {!selectedId ? (
              <div className="flex flex-1 flex-col items-center justify-center gap-2 px-6 text-center">
                <MessageSquare className="h-8 w-8 text-fg-tertiary" aria-hidden />
                <p className="text-body-md text-fg-primary">Select a conversation</p>
                <p className="text-body-sm text-fg-secondary">Or start a new one to begin messaging.</p>
              </div>
            ) : (
              <>
                <header className="border-b border-border-default px-4 py-3">
                  <h2 className="text-body-md font-medium text-fg-primary">
                    {active?.subject || 'Conversation'}
                  </h2>
                </header>
                <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-4">
                  {threadQuery.isLoading ? (
                    <p className="inline-flex items-center gap-2 text-body-sm text-fg-secondary">
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                      Loading messages…
                    </p>
                  ) : messages.length === 0 ? (
                    <p className="text-body-sm text-fg-secondary">No messages in this thread yet.</p>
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
                    placeholder="Write a message…"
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
      </div>

      <FormDrawer
        open={composeOpen}
        onOpenChange={(value) => {
          if (!value) setComposeOpen(false);
        }}
        title="New conversation"
        description="Optionally assign a support worker from the talent pool so they see the thread in their inbox."
        onClose={() => setComposeOpen(false)}
        footer={(
          <div className="grid grid-cols-2 gap-3">
            <Button type="button" variant="secondary" size="lg" className="w-full cursor-pointer" onClick={() => setComposeOpen(false)}>
              Cancel
            </Button>
            <Button
              type="submit"
              form="new-conversation-form"
              variant="primary"
              size="lg"
              className="w-full cursor-pointer"
              loading={createMutation.isPending}
            >
              Create
            </Button>
          </div>
        )}
      >
        <form
          id="new-conversation-form"
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            createMutation.mutate({
              subject: subject.trim() || 'Support conversation',
              body: firstBody.trim() || undefined,
              workerUserId: workerUserId || undefined,
            });
          }}
        >
          <label className="flex flex-col gap-1.5">
            <span className="text-body-sm font-medium text-fg-secondary">Subject</span>
            <Input
              size="md"
              value={subject}
              onChange={(event) => setSubject(event.target.value)}
              placeholder="e.g. Schedule for next week"
              className="bg-bg-secondary focus-within:bg-bg-primary"
            />
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-body-sm font-medium text-fg-secondary">Worker (optional)</span>
            <select
              className={filterSelectClass}
              value={workerUserId}
              onChange={(event) => setWorkerUserId(event.target.value)}
            >
              <option value="">Unassigned</option>
              {workersQuery.isLoading ? (
                <option value="" disabled>
                  Loading workers…
                </option>
              ) : null}
              {workers.map((worker) => {
                const id = worker.userId || worker.user?._id;
                if (!id) return null;
                const label =
                  [worker.user?.firstName, worker.user?.lastName].filter(Boolean).join(' ')
                  || 'Worker';
                return (
                  <option key={id} value={id}>
                    {label}
                    {worker.availability?.suburb ? ` · ${worker.availability.suburb}` : ''}
                  </option>
                );
              })}
            </select>
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-body-sm font-medium text-fg-secondary">First message (optional)</span>
            <Input
              size="md"
              value={firstBody}
              onChange={(event) => setFirstBody(event.target.value)}
              placeholder="Hello…"
              className="bg-bg-secondary focus-within:bg-bg-primary"
            />
          </label>
        </form>
      </FormDrawer>
    </ClientPage>
  );
}
