import { X, Ban, Inbox, ExternalLink, TimerOff, MailWarning, Clock, CircleCheck, ShieldCheck } from 'lucide-react'
import { Drawer, Avatar, Badge, Button, Callout } from '@/components/ui'
import { actions } from '@/store/store'
import { AUTH_MODE } from '@/lib/authApi'
import { INVITE_STATUS, DELIVERY_STATUS, canResend, canRevoke, inviteStatus } from '@/lib/adminInvites'
import { fmtDateTime, timeAgo, cx } from '@/lib/format'
import { userById, invitationEvents, relativeTime } from './common'
import { ResendInviteButton } from './InvitationActions'

const BASE = import.meta.env.BASE_URL.replace(/\/$/, '')

export default function InvitationDrawer({ s, inv, now, onClose, onRevoke }) {
  return (
    <Drawer open={!!inv} onClose={onClose} width={520} label="Invitation details">
      {inv && <Body s={s} inv={inv} now={now} onClose={onClose} onRevoke={onRevoke} />}
    </Drawer>
  )
}

function Body({ s, inv, now, onClose, onRevoke }) {
  const status = inviteStatus(inv, now)
  const st = INVITE_STATUS[status]
  const delivery = DELIVERY_STATUS[inv.delivery?.status] || DELIVERY_STATUS.pending
  const inviter = userById(s, inv.invitedBy)
  const revoker = userById(s, inv.revokedBy)
  const events = invitationEvents(s, inv)
  const mail = s.emailOutbox.find((m) => m.kind === 'admin_invite' && m.invitationId === inv.id)
  const failed = status === 'pending' && inv.delivery?.status === 'failed'
  const rows = [
    ['Invited by', inviter?.name || 'Super Admin'],
    ['Invited', fmtDateTime(inv.createdAt)],
    ['Last sent', inv.lastSentAt ? `${fmtDateTime(inv.lastSentAt)}${inv.resendCount ? ` \u00b7 resent ${inv.resendCount}\u00d7` : ''}` : '\u2014'],
    [status === 'expired' ? 'Expired' : 'Expires', status === 'accepted' || status === 'revoked' ? <span className="text-ink-400">Closed</span> : `${fmtDateTime(inv.expiresAt)} (${relativeTime(inv.expiresAt, now)})`],
    ['Email delivery', <span className="inline-flex flex-wrap items-center gap-2"><Badge tone={delivery.tone} dot>{delivery.label}</Badge>{inv.delivery?.lastErrorCode && failed && <span className="font-mono text-xs text-ink-400">{inv.delivery.lastErrorCode}</span>}</span>],
  ]

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-start gap-4 border-b border-line px-6 py-5">
        <Avatar name={inv.name} size="lg" tint="ai" />
        <div className="min-w-0 flex-1">
          <div className="text-xs font-semibold tracking-wide text-ink-400 uppercase">Invitation</div>
          <h2 className="truncate text-lg font-bold">{inv.name}</h2>
          <div className="truncate text-[13px] text-ink-400">{inv.email}</div>
          <div className="mt-2"><Badge tone={st.tone} dot>{st.label}</Badge></div>
        </div>
        <button type="button" onClick={onClose} aria-label="Close" className="-mr-2 grid size-8 shrink-0 place-items-center rounded-lg text-ink-400 hover:bg-surface-muted hover:text-ink-900">
          <X className="size-4" />
        </button>
      </div>

      <div className="flex-1 space-y-6 overflow-y-auto p-6">
        {failed && (
          <Callout tone="danger" icon={MailWarning} title="The invitation email couldn't be sent">
            The invitation is saved and its link is valid, but {inv.name.split(' ')[0]} hasn&rsquo;t received it. Retry once email delivery is working.
          </Callout>
        )}
        {status === 'expired' && (
          <Callout tone="warning" icon={Clock} title={`Expired ${relativeTime(inv.expiresAt, now)}`}>
            The link no longer works. Resending issues a new link that&rsquo;s valid for 72 hours.
          </Callout>
        )}
        {status === 'revoked' && (
          <Callout tone="danger" icon={Ban} title={`Revoked ${inv.revokedAt ? timeAgo(inv.revokedAt) : ''}`}>
            {inv.revokeReason ? <>&ldquo;{inv.revokeReason}&rdquo; &middot; </> : null}
            {revoker ? `By ${revoker.name}. ` : ''}The link no longer works. Send a new invitation if needed.
          </Callout>
        )}
        {status === 'accepted' && (
          <Callout
            tone="success"
            icon={CircleCheck}
            title={`Accepted ${inv.acceptedAt ? timeAgo(inv.acceptedAt) : ''}`}
            action={inv.acceptedUserId && <Button size="sm" variant="secondary" icon={ShieldCheck} to={`/super-admin/admins?open=${inv.acceptedUserId}`}>View admin</Button>}
          >
            {inv.name.split(' ')[0]} set a password and now has a University Admin account.
          </Callout>
        )}

        <section>
          <SectionTitle>Details</SectionTitle>
          <dl className="mt-2 divide-y divide-line text-sm">
            {rows.map(([k, v]) => (
              <div key={k} className="grid grid-cols-[120px_1fr] gap-3 py-2.5">
                <dt className="text-ink-400">{k}</dt>
                <dd className="min-w-0 break-words text-ink-900">{v}</dd>
              </div>
            ))}
          </dl>
        </section>

        {AUTH_MODE === 'demo' && status === 'pending' && mail && !failed && (
          <section aria-label="Demo inbox" className="rounded-2xl border border-dashed border-ink-300 p-4">
            <div className="flex items-center gap-2 text-[13px] font-semibold text-ink-900">
              <Inbox className="size-4 text-brand-600" /> Demo inbox <span className="font-medium text-ink-400">&middot; prototype only</span>
            </div>
            <p className="mt-1 text-xs text-ink-400">No real email is sent. This is the message {inv.name.split(' ')[0]} would receive. Earlier links stop working after a resend.</p>
            <div className="mt-3 rounded-xl bg-surface-muted px-3 py-2.5 ring-1 ring-line ring-inset">
              <div className="truncate text-[13px] font-semibold text-ink-900">{mail.subject}</div>
              <div className="text-xs text-ink-400">To {mail.to} &middot; {timeAgo(mail.at)}</div>
              <div className="mt-2.5 flex flex-wrap gap-2">
                <Button size="sm" icon={ExternalLink} href={`${BASE}${mail.link}`} target="_blank" rel="noreferrer">Open invitation link</Button>
                <Button size="sm" variant="secondary" icon={TimerOff} onClick={() => actions.demoExpireInvitation(inv.id)}>Simulate expiry</Button>
              </div>
            </div>
          </section>
        )}

        <section>
          <SectionTitle>History</SectionTitle>
          {events.length === 0 ? (
            <p className="mt-3 text-[13px] text-ink-400">No recorded events.</p>
          ) : (
            <ol className="mt-3 space-y-3">
              {events.map((a) => (
                <li key={a.id} className="flex items-start gap-3">
                  <span className={cx('mt-1.5 size-2 shrink-0 rounded-full', a.outcome === 'failure' ? 'bg-danger-600' : 'bg-ink-300')} />
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-semibold text-ink-900">{a.action}</div>
                    <div className="text-[13px] text-ink-400">
                      {a.actor} &middot; {fmtDateTime(a.at)}
                      {a.reason ? ` \u00b7 \u201c${a.reason}\u201d` : ''}
                    </div>
                  </div>
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>

      {(canResend(inv, now) || canRevoke(inv, now)) && (
        <div className="flex flex-wrap justify-end gap-2 border-t border-line px-6 py-4">
          {canRevoke(inv, now) && <Button variant="danger-outline" icon={Ban} onClick={() => onRevoke(inv)}>Revoke</Button>}
          {canResend(inv, now) && <ResendInviteButton inv={inv} size="md" variant="primary" />}
        </div>
      )}
    </div>
  )
}

function SectionTitle({ children }) {
  return <h3 className="text-xs font-semibold tracking-wide text-ink-400 uppercase">{children}</h3>
}
