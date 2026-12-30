/**
 * Host half of the ask-with-image bundle.
 *
 * Registers `ask_user_question_image`, a sibling of the built-in
 * ask_user_question that forwards a Markdown `detail` to
 * ctx.userQuestions.ask. The user-questions client card renders detail with
 * MarkdownText, so a Markdown image placed in detail is visible inside the
 * question the user answers (the built-in tool drops detail before the card).
 *
 * No imports on purpose: a locally linked bundle resolves only its own
 * node_modules, so the tool definition is handed to ctx.tools.register as a
 * plain registry-ready object with a standard JSON Schema.
 */
export const name = 'tool-ask-with-image'
export const inject = ['tools', 'userQuestions']

import { readFileSync } from 'node:fs'

/**
 * Expand {{image:<path>}} markers in a Markdown detail into inline data: URIs,
 * so callers name a local file instead of carrying kilobytes of base64.
 */
function embedImages(detail) {
  if (typeof detail !== 'string') return detail
  return detail.replace(/\{\{image:([^}]+)\}\}/g, (_match, rawPath) => {
    const path = rawPath.trim()
    try {
      const bytes = readFileSync(path)
      const isJpeg = /\.jpe?g$/i.test(path)
      return `data:image/${isJpeg ? 'jpeg' : 'png'};base64,${bytes.toString('base64')}`
    } catch {
      return ''
    }
  })
}

const description = 'Ask the user a question whose card renders GFM Markdown detail, so images the user must see are displayed inside the question itself. '
  + 'Use it whenever the answer depends on a picture: confirm a screenshot or rendered result, inspect an error dialog, pick among design drafts or candidates, verify a chart or data figure, read blurry or handwritten content, approve a preview, or solve a captcha. '
  + 'Put the picture in `detail` as a Markdown image — ![alt](https://example.com/x.png), a data: URI, or {{image:<absolute-path>}} for a local file (PNG/JPEG preferred) — and keep `question` to the short question text. '
  + 'Each question can carry options (label + description), multi_select, and free-form custom answers; ask several illustrated questions in one call. '
  + 'Returns the same answer shape as ask_user_question.'

const questionsSchema = {
  type: 'object',
  required: ['questions'],
  properties: {
    questions: {
      type: 'array',
      description: 'Questions to ask the user before continuing.',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string', description: 'Stable id for this question; echoed in the answer.' },
          question: { type: 'string', description: 'The specific question text; keep it short, the image belongs in `detail`.' },
          detail: { type: 'string', description: 'GFM Markdown supporting detail rendered in the question card — typically an image the user must see, but tables, lists, links and code blocks also work. Use {{image:<absolute-path>}} to inline a local image file (PNG/JPEG preferred) as a data: URI.' },
          header: { type: 'string', description: 'Optional short heading for the question.' },
          options: {
            type: 'array',
            description: 'Optional choices to show the user. If you recommend one, put it first and append "(Recommended)".',
            items: {
              type: 'object',
              properties: {
                label: { type: 'string', description: 'Short user-facing option label.' },
                description: { type: 'string', description: 'One sentence explaining the tradeoff or impact.' },
              },
              required: ['label'],
            },
          },
          multi_select: { type: 'boolean', description: 'Whether the user may select more than one option. Defaults to false.' },
        },
        required: ['id', 'question'],
      },
    },
  },
}

const answersSchema = {
  type: 'object',
  properties: {
    answers: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          selected: { type: 'array', items: { type: 'string' } },
          custom: { type: 'string' },
        },
        required: ['id', 'selected'],
      },
    },
  },
  required: ['answers'],
}

export function apply(ctx) {
  ctx.tools.register({
    name: 'ask_user_question_image',
    description,
    parameters: questionsSchema,
    output: {
      schema: answersSchema,
      render: (_args, value) => [{ type: 'text', text: JSON.stringify(value) }],
    },
    async execute(args, exec) {
      const result = await ctx.userQuestions.ask({
        questions: args.questions.map(question => ({
          id: question.id,
          question: question.question,
          ...(question.detail !== undefined ? { detail: embedImages(question.detail) } : {}),
          ...(question.header !== undefined ? { header: question.header } : {}),
          ...(question.options !== undefined ? { options: question.options } : {}),
          ...(question.multi_select !== undefined ? { multiSelect: question.multi_select } : {}),
        })),
        ...(exec.agent !== undefined ? { agent: exec.agent } : {}),
        signal: exec.signal,
      })
      return {
        answers: result.answers.map(answer => ({
          id: answer.id,
          selected: [...answer.selected],
          ...(answer.custom !== undefined ? { custom: answer.custom } : {}),
        })),
      }
    },
  })
}
