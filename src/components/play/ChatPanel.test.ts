import { describe, it, expect } from 'bun:test'
import { buildConversations, canReport, mergeChat, recentContacts } from './ChatPanel'
import type { ChatMessage } from '@/lib/spacemolt/uiStore'

const msg = (m: Partial<ChatMessage>): ChatMessage => ({ channel: 'private', content: 'hi', ...m }) as ChatMessage

describe('ChatPanel history merge', () => {
  it('merges history pages and live messages oldest-first without duplicates', () => {
    const a = msg({ id: '1', timestamp: '2026-11-08T10:00:00Z' })
    const b = msg({ id: '2', timestamp: '2026-11-08T10:01:00Z' })
    const c = msg({ id: '3', timestamp: '2026-11-08T10:02:00Z' })
    expect(mergeChat([c, b], [a, b]).map((m) => m.id)).toEqual(['1', '2', '3'])
  })
})

describe('ChatPanel DM inbox', () => {
  it('groups by partner, newest conversation first, keeping the incoming sender id', () => {
    const list = buildConversations([
      msg({ id: '1', sender: 'Ana', sender_id: 'p-ana', timestamp: '2026-11-08T10:00:00Z' }),
      msg({ id: '2', sender: 'Me', sender_id: 'me', target_name: 'Bo', timestamp: '2026-11-08T10:01:00Z' }),
      msg({ id: '3', sender: 'Me', sender_id: 'me', target_name: 'ana', timestamp: '2026-11-08T10:02:00Z' }),
      msg({ id: '4', channel: 'local', sender: 'Cy', sender_id: 'p-cy' }),
    ], 'me')
    expect(list.map((c) => [c.name, c.id, c.last.id])).toEqual([['ana', 'p-ana', '3'], ['Bo', 'Bo', '2']])
  })

  it('keeps crew mail distinct from pilots with the same display name', () => {
    const messages = [
      msg({ id: 'crew', sender_id: 'pirate_kael', sender: 'Kael' }),
      msg({ id: 'pilot', sender_id: 'p1', sender: 'Kael' }),
      msg({ id: 'out', sender_id: 'me', target_id: 'me:pirate_kael', target_name: 'Kael' }),
    ]
    const list = buildConversations(messages, 'me')
    expect(list.map(c => c.id).sort()).toEqual(['crew:pirate_kael', 'p1'])
    expect(buildConversations(messages.slice(2), 'me')[0].id).toBe('crew:pirate_kael')
    expect(recentContacts(messages, 'me')).toEqual(['crew:pirate_kael', 'Kael'])
  })

  it('lists recent contacts without the player and without duplicates', () => {
    const contacts = recentContacts([
      msg({ channel: 'local', sender: 'Cy', sender_id: 'p-cy' }),
      msg({ channel: 'system', sender: 'Ana', sender_id: 'p-ana' }),
      msg({ sender: 'Me', sender_id: 'me', target_name: 'Cy' }),
      msg({ channel: 'faction', sender: 'Dee', sender_id: 'p-dee' }),
    ], 'me')
    expect(contacts).toEqual(['Cy', 'Ana'])
  })
})

describe('ChatPanel report', () => {
  it('offers Report only on other players\' lines that carry an id', () => {
    expect(canReport(msg({ id: '1', sender_id: 'p-ana' }), 'me')).toBe(true)
    expect(canReport(msg({ id: '2', sender_id: 'me' }), 'me')).toBe(false)
    expect(canReport(msg({ sender_id: 'p-ana' }), 'me')).toBe(false)
    expect(canReport(msg({ id: '3', sender_id: 'p-ana' }), undefined)).toBe(false)
  })
})
