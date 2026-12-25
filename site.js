(() => {
  'use strict'
  const $ = selector => document.querySelector(selector)
  const all = selector => Array.from(document.querySelectorAll(selector))
  const project = window.DYCOPART || {}
  function configureLink(selector, url, domain) {
    if (!url) return
    const tag = $(selector)
    try {
      const parsed = new URL(url)
      if (parsed.protocol !== 'https:' || parsed.hostname.replace(/^www\./, '') !== domain) return
      if (parsed.username || parsed.password) return
      tag.href = parsed.href
      tag.removeAttribute('aria-disabled')
      tag.removeAttribute('title')
    } catch { /* Keep the static link or the pending arXiv label. */ }
  }
  configureLink('[data-arxiv]', project.arxiv, 'arxiv.org')
  configureLink('[data-openreview]', project.openreview, 'openreview.net')
  configureLink('[data-repository]', project.repository, 'github.com')

  const institutions = new Map()
  const authors = $('#authors')
  const institutes = $('#institutes')
  authors.replaceChildren()
  institutes.replaceChildren()
  $('#corresponding').hidden = true
  function superscript(value) {
    const sup = document.createElement('sup')
    sup.textContent = value
    return sup
  }
  for (const author of project.authors || []) {
    if (!author.name) continue
    const tag = document.createElement('span')
    tag.textContent = author.name
    const labels = author.affiliations || [author.affiliation]
    const numbers = []
    for (const label of new Set(labels.filter(Boolean))) {
      if (!institutions.has(label)) {
        const number = institutions.size + 1
        institutions.set(label, number)
        const item = document.createElement('span')
        item.append(superscript(number), label)
        institutes.append(item)
      }
      numbers.push(institutions.get(label))
    }
    if (author.corresponding) {
      numbers.push('*')
      $('#corresponding').hidden = false
    }
    tag.append(superscript(numbers.join(',')))
    authors.append(tag)
  }
  // Keep the logos in the same order as the numbered affiliations.
  const logos = new Map(all('.logos img').map(img => [img.alt, img]))
  const orderedLogos = Array.from(institutions.keys(), name => logos.get(name))
  $('.logos').replaceChildren(...orderedLogos.filter(Boolean))

  const modal = $('#figure-dialog')
  const picture = modal.querySelector('img')
  all('.zoom').forEach(button => button.addEventListener('click', () => {
    const source = button.querySelector('img')
    picture.src = source.src
    picture.alt = source.alt
    modal.showModal()
  }))
  picture.addEventListener('click', () => modal.classList.toggle('actual-size'))
  modal.addEventListener('click', event => { if (event.target === modal) modal.close() })
  modal.addEventListener('close', () => modal.classList.remove('actual-size'))
  if (project.bibtex && project.bibtex.trim()) {
    $('#citation').hidden = false
    $('#bibtex').textContent = project.bibtex.trim()
    $('#copy').addEventListener('click', async () => {
      const label = $('#copy')
      try {
        await navigator.clipboard.writeText($('#bibtex').textContent)
        label.textContent = 'Copied'
      } catch {
        const range = document.createRange()
        range.selectNodeContents($('#bibtex'))
        const selection = window.getSelection()
        selection.removeAllRanges()
        selection.addRange(range)
        label.textContent = 'Press Ctrl/Cmd + C'
      }
      setTimeout(() => { label.textContent = 'Copy BibTeX' }, 2600)
    })
  }
  const preview = $('#preview')
  const play = $('#play-preview')
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')
  function togglePreview() {
    if (preview.paused) {
      preview.play().catch(() => { preview.controls = true })
    } else preview.pause()
  }
  play.hidden = false
  preview.controls = false
  play.addEventListener('click', togglePreview)
  preview.addEventListener('play', () => { play.textContent = 'Pause' })
  preview.addEventListener('pause', () => { play.textContent = 'Play' })
  preview.addEventListener('error', () => {
    preview.hidden = true
    play.hidden = true
  })
  if (!reducedMotion.matches) togglePreview()
  reducedMotion.addEventListener('change', () => { if (reducedMotion.matches) preview.pause() })

  function playFrom(video, at) {
    if (video.readyState >= 1) video.currentTime = at
    else {
      video.onloadedmetadata = () => { video.currentTime = at; video.onloadedmetadata = null }
      if (video.networkState === 0) video.load()
    }
    video.play().catch(() => { /* The native controls stay available. */ })
  }
  const comparison = $('#comparison')
  $('#chapters').hidden = false
  comparison.addEventListener('play', () => preview.pause())
  const chapters = all('[data-seek]')
  chapters.forEach(b => b.addEventListener('click', () => {
    playFrom(comparison, Number(b.dataset.seek))
    if (matchMedia('(max-width: 690px)').matches) comparison.scrollIntoView({block: 'center'})
  }))
  comparison.addEventListener('timeupdate', () => {
    const time = comparison.currentTime
    chapters.forEach((b, i) => {
      if (time >= Number(b.dataset.seek) - .2 &&
          time < (chapters[i + 1] ? Number(chapters[i + 1].dataset.seek) - .2 : 31)) {
        b.setAttribute('aria-current', 'true')
      } else b.removeAttribute('aria-current')
    })
  })
  // Each selection keeps the figure, caption and controls together.
  function selectPanel(group, targets) {
    const buttons = all(group + ' button')
    const panels = all(targets)
    function select(button, requested = false) {
      const id = button.getAttribute('aria-controls')
      panels.forEach(panel => {
        panel.hidden = panel.id !== id
        if (requested && !panel.hidden) {
          panel.querySelectorAll('img').forEach(image => { image.loading = 'eager' })
        }
      })
      buttons.forEach(item => item.setAttribute('aria-pressed', String(item === button)))
    }
    buttons.forEach(button => button.addEventListener('click', () => select(button, true)))
    select(buttons[0])
    $(group).hidden = false
  }
  selectPanel('#datasets', '.scores')
  selectPanel('#figure-choices', '#panels figure')

  const more = $('#more-methods')
  more.hidden = false
  more.addEventListener('click', () => {
    const expand = more.getAttribute('aria-expanded') !== 'true'
    more.setAttribute('aria-expanded', String(expand))
    more.textContent = expand ? 'Show fewer methods' : 'Show all methods'
    all('.scores [data-extra]').forEach(row => { row.hidden = !expand })
    if (expand) {
      $('#results').scrollIntoView({block: 'start'})
    }
  })

  const measures = ['R@3 ↑', 'FID ↓', 'KFID ↓', 'TC ↑', 'SC ↑']
  const tables = {
    modules: {
      header: ['Model', 'R@3 ↑', 'FID ↓', 'TC ↑', 'SC ↑'],
      rows: [
        ['Baseline', .832, .085, .603, .742],
        ['Base + FP', .835, .069, .433, .591],
        ['Base + DPL', .844, .058, .614, .769],
        ['Base + FP + DCCR', .841, .052, .607, .762],
        ['DyCoPart (Ours)', .848, .041, .623, .777]
      ],
      note: 'Table 3a. FP denotes fixed-part modeling, DPL denotes Dynamic Part Learning, and DCCR denotes the Directed Causal Coordination Rectifier. TC and SC measure temporal and spatial coherence.'
    },
    assignments: {
      header: ['Assignment rule', ...measures],
      rows: [
        ['Anatomical hard assignment', .833, .079, .291, .478, .636],
        ['Anatomical prior only', null, .077, null, .531, .681],
        ['One assignment per sequence', .834, .076, .281, .520, .669],
        ['One assignment per frame (DPL)', .844, .058, .218, .614, .769]
      ],
      note: 'Table 12 · HumanML3D. These four variants share feature processing with DCCR off. KFID measures kinematic fidelity. A dash marks an unreported value.'
    },
    edges: {
      header: ['Mechanism and source frames', ...measures],
      rows: [
        ['DPL alone', .844, .058, .218, .614, .769],
        ['Attention · previous', .843, .061, .224, .612, .767],
        ['Attention · same', .842, .064, .230, .609, .764],
        ['Attention · both adjacent', .844, .059, .220, .613, .768],
        ['DCCR · same', .846, .048, .203, .618, .773],
        ['DCCR · both adjacent', .846, .046, .201, .619, .774],
        ['DCCR · previous', .848, .041, .191, .623, .777]
      ],
      note: 'Table 13 · HumanML3D. The source frame varies within each mechanism. DCCR uses conditional edge biases and gates. TC and SC measure temporal and spatial coherence.'
    }
  }

  function showAblation(name) {
    const source = tables[name]
    const table = $('#ablation')
    table.replaceChildren()
    const header = table.createTHead().insertRow()
    const body = table.createTBody()
    source.header.forEach(title => {
      const cell = document.createElement('th')
      cell.scope = 'col'
      cell.textContent = title
      header.append(cell)
    })
    source.rows.forEach(([label, ...values]) => {
      const row = body.insertRow()
      const first = document.createElement('th')
      first.scope = 'row'
      first.textContent = label
      row.append(first)
      values.forEach(v => { row.insertCell().textContent = v === null ? '–' : v.toFixed(3) })
    })
    $('#table-note').textContent = source.note
  }
  const tabs = all('[data-view]')
  tabs.forEach(button => button.addEventListener('click', () => {
    tabs.forEach(tab => tab.setAttribute('aria-pressed', String(tab === button)))
    showAblation(button.dataset.view)
  }))
  showAblation('modules')
  $('#ablations').hidden = false
})()
