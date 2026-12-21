/**
 * Live Web Documentation & Knowledge Lookup for the Frictioneer Agent.
 * Lets the agent pull fresh Blender Python API docs, Unity 6 scripting docs,
 * and 3D animation/shader references from the web when iterating.
 */

export interface WebDocResult {
  title: string
  url: string
  snippet: string
}

export interface WebDocsResponse {
  ok: boolean
  query: string
  source: string
  results: WebDocResult[]
  error?: string
}

function stripHtml(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, ' ')
    .trim()
}

export async function searchWebDocs(
  query: string,
  domain: 'blender' | 'unity' | 'general' = 'general',
  limit = 6
): Promise<WebDocsResponse> {
  const cleanQuery = query.trim()
  if (!cleanQuery) {
    return { ok: false, query: '', source: domain, results: [], error: 'Query is empty' }
  }

  const scopedQuery =
    domain === 'blender'
      ? `site:docs.blender.org/api ${cleanQuery}`
      : domain === 'unity'
      ? `site:docs.unity3d.com/6000.0 ${cleanQuery}`
      : `${cleanQuery} blender OR unity 3d`

  const results: WebDocResult[] = []

  // 1) Try DuckDuckGo HTML lite endpoint (zero API key, fast, reliable)
  try {
    const url = `https://html.duckduckgo.com/html/?q=${encodeURIComponent(scopedQuery)}`
    const res = await fetch(url, {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
        Accept: 'text/html'
      },
      signal: AbortSignal.timeout(12_000)
    })

    if (res.ok) {
      const html = await res.text()
      const blockRegex =
        /<a[^>]*class="result__a"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>[\s\S]*?(?:<a[^>]*class="result__snippet"[^>]*>([\s\S]*?)<\/a>|<div[^>]*class="result__snippet"[^>]*>([\s\S]*?)<\/div>)/gi
      let match: RegExpExecArray | null
      while ((match = blockRegex.exec(html)) !== null && results.length < limit) {
        let href = match[1] || ''
        const uddg = href.match(/[?&]uddg=([^&]+)/)
        if (uddg) {
          try {
            href = decodeURIComponent(uddg[1])
          } catch {
            // keep raw href
          }
        }
        const title = stripHtml(match[2] || '')
        const snippet = stripHtml(match[3] || match[4] || '')
        if (title && href) {
          results.push({ title, url: href, snippet: snippet.slice(0, 380) })
        }
      }
    }
  } catch {
    // fall through to Wikipedia / DDG instant API
  }

  // 2) Fallback: DuckDuckGo Instant Answer JSON API
  if (results.length === 0) {
    try {
      const url = `https://api.duckduckgo.com/?q=${encodeURIComponent(cleanQuery)}&format=json&no_html=1&skip_disambig=1`
      const res = await fetch(url, {
        headers: { 'User-Agent': 'FrictioneerIDE/1.0' },
        signal: AbortSignal.timeout(10_000)
      })
      if (res.ok) {
        const data = (await res.json()) as {
          Heading?: string
          AbstractText?: string
          AbstractURL?: string
          RelatedTopics?: Array<{ Text?: string; FirstURL?: string }>
        }
        if (data.AbstractText && data.AbstractURL) {
          results.push({
            title: data.Heading || cleanQuery,
            url: data.AbstractURL,
            snippet: data.AbstractText.slice(0, 420)
          })
        }
        for (const t of data.RelatedTopics || []) {
          if (results.length >= limit) break
          if (t.Text && t.FirstURL) {
            results.push({
              title: t.Text.split(' - ')[0].slice(0, 90),
              url: t.FirstURL,
              snippet: t.Text.slice(0, 320)
            })
          }
        }
      }
    } catch (err) {
      return {
        ok: false,
        query: cleanQuery,
        source: domain,
        results: [],
        error: err instanceof Error ? err.message : String(err)
      }
    }
  }

  return {
    ok: results.length > 0,
    query: cleanQuery,
    source: domain,
    results,
    error: results.length === 0 ? 'No web documentation matches found for that query.' : undefined
  }
}

/**
 * Fetches a specific documentation page (Blender API, Unity Docs, etc.) and extracts clean text
 * so the agent can read exact operator signatures and examples.
 */
export async function fetchWebDocPage(url: string, maxChars = 6000): Promise<{
  ok: boolean
  url: string
  content?: string
  error?: string
}> {
  if (!/^https?:\/\//i.test(url)) {
    return { ok: false, url, error: 'URL must start with http:// or https://' }
  }
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': 'FrictioneerIDE/1.0 (3D Game Builder Docs Reader)' },
      signal: AbortSignal.timeout(12_000)
    })
    if (!res.ok) {
      return { ok: false, url, error: `HTTP ${res.status} fetching ${url}` }
    }
    const html = await res.text()
    const text = stripHtml(html).slice(0, maxChars)
    return { ok: true, url, content: text }
  } catch (err) {
    return { ok: false, url, error: err instanceof Error ? err.message : String(err) }
  }
}
