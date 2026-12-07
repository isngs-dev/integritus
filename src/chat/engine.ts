import spec from './chat-spec.json'
import { runTool } from './tools'
import { getToken } from '../lib/session'
import type { Rec } from '../lib/types'

type Block = { type: string; [k: string]: unknown }
export interface ApiMsg { role: 'user' | 'assistant'; content: string | Block[] }

const TOOL_LABEL: Record<string, string> = {
  get_overview: 'Reading the dashboard overview', aggregate: 'Counting and grouping the data', compare: 'Comparing the periods', section_scores: 'Checking section scores',
  question_stats: 'Analysing form questions', list_shops: 'Looking up shops', get_form: 'Opening the form', list_values: 'Checking names and values',
}
export const toolLabel = (n: string) => TOOL_LABEL[n] ?? 'Analysing'
void spec // the tool schemas live on the server; this import keeps the spec and the tool names in sync at build time

async function post(messages: ApiMsg[]): Promise<{ content: Block[]; stop_reason: string }> {
  const tok = getToken()
  if (!tok) throw new Error('Please sign out and sign in again to use the assistant.')
  const res = await fetch('/api/chat', { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${tok}` }, body: JSON.stringify({ messages }) })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.error ?? 'The assistant is not available right now.')
  return data
}

/** Sends the conversation, runs the assistant's data lookups here in the browser, and loops until it has the final answer. */
export async function ask(history: ApiMsg[], question: string, all: Rec[], onStep: (s: string) => void): Promise<{ history: ApiMsg[]; answer: string }> {
  const msgs: ApiMsg[] = [...history, { role: 'user', content: question }]
  for (let i = 0; i < 10; i++) {
    onStep(i === 0 ? 'Thinking…' : 'Putting the answer together…')
    const r = await post(msgs)
    msgs.push({ role: 'assistant', content: r.content })
    const calls = r.content.filter(b => b.type === 'tool_use')
    if (r.stop_reason === 'tool_use' && calls.length) {
      onStep(`${calls.map(c => toolLabel(String(c.name))).filter((v, k, a) => a.indexOf(v) === k).join(' · ')}…`)
      await new Promise(res => setTimeout(res, 0)) // let the status paint
      msgs.push({ role: 'user', content: calls.map(c => ({ type: 'tool_result', tool_use_id: c.id as string, content: runTool(String(c.name), c.input, all) })) })
      continue
    }
    const text = r.content.filter(b => b.type === 'text').map(b => String(b.text ?? '')).join('\n\n').trim()
    return { history: msgs, answer: text || 'I could not put an answer together. Please rephrase the question.' }
  }
  return { history: msgs, answer: 'That question needed too many steps. Please ask it in smaller parts.' }
}

export const historySize = (h: ApiMsg[]) => JSON.stringify(h).length
