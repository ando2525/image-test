import { useEffect, useRef, useState } from 'react'

const KEY = 'photo-uploader-v1'
const MAX_ITEMS = 12
const MAX_SIZE = 1280 // 長辺の最大px（保存容量を抑えるため縮小）

// スマホ・タブレット判定（指で操作する端末）
function useIsTouch() {
  const q = '(pointer: coarse)'
  const [touch, setTouch] = useState(() => window.matchMedia(q).matches)
  useEffect(() => {
    const mq = window.matchMedia(q)
    const on = () => setTouch(mq.matches)
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [])
  return touch
}

function load() {
  try {
    return JSON.parse(localStorage.getItem(KEY)) || { items: [], current: null }
  } catch {
    return { items: [], current: null }
  }
}

function save(state) {
  try {
    localStorage.setItem(KEY, JSON.stringify(state))
    return true
  } catch {
    return false
  }
}

// 画像を読み込み、縮小してJPEGのdata URLにする（EXIFの向きはブラウザが補正）
function resize(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      const scale = Math.min(1, MAX_SIZE / Math.max(img.width, img.height))
      const w = Math.round(img.width * scale)
      const h = Math.round(img.height * scale)
      const c = document.createElement('canvas')
      c.width = w
      c.height = h
      c.getContext('2d').drawImage(img, 0, 0, w, h)
      URL.revokeObjectURL(url)
      resolve({ src: c.toDataURL('image/jpeg', 0.82), w, h })
    }
    img.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error('画像を読み込めませんでした'))
    }
    img.src = url
  })
}

function fmtDate(t) {
  const d = new Date(t)
  return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

function CameraIcon() {
  return (
    <svg viewBox="0 0 24 24" width="28" height="28" aria-hidden="true">
      <path fill="currentColor" d="M9 3 7.2 5H4a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-3.2L15 3H9Zm3 5a5 5 0 1 1 0 10 5 5 0 0 1 0-10Zm0 2a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z" />
    </svg>
  )
}

export default function App() {
  const [state, setState] = useState(load)
  const [busy, setBusy] = useState(false)
  const [drag, setDrag] = useState(false)
  const [toast, setToast] = useState(null)
  const cameraRef = useRef(null)
  const pickRef = useRef(null)
  const isTouch = useIsTouch()

  const current = state.items.find((i) => i.id === state.current)

  function commit(next, msg, undo) {
    setState(next)
    const ok = save(next)
    setToast({ msg: ok ? msg : `${msg}（この端末には保存できませんでした）`, undo })
  }

  useEffect(() => {
    if (!toast) return
    const t = setTimeout(() => setToast(null), 4000)
    return () => clearTimeout(t)
  }, [toast])

  async function handleFiles(files) {
    const list = [...files].filter((f) => f.type.startsWith('image/'))
    if (!list.length) {
      setToast({ msg: '画像ファイルを選んでください' })
      return
    }
    setBusy(true)
    try {
      const prev = state
      const added = []
      for (const f of list) {
        const r = await resize(f)
        added.push({ id: crypto.randomUUID(), name: f.name || 'カメラで撮影', at: Date.now(), ...r })
      }
      // 最後の1枚をそのまま「設定中」にする
      const next = {
        items: [...added.reverse(), ...prev.items].slice(0, MAX_ITEMS),
        current: added[0].id,
      }
      commit(next, list.length > 1 ? `${list.length}枚アップロードして設定しました` : '写真を設定しました', prev)
    } catch (e) {
      setToast({ msg: e.message })
    } finally {
      setBusy(false)
    }
  }

  function onInput(e) {
    if (e.target.files?.length) handleFiles(e.target.files)
    e.target.value = '' // 同じ写真を続けて選べるようにリセット
  }

  function select(id) {
    if (id === state.current) return
    commit({ ...state, current: id }, 'この写真に変更しました', state)
  }

  function remove(id) {
    const items = state.items.filter((i) => i.id !== id)
    const curr = state.current === id ? items[0]?.id ?? null : state.current
    commit({ items, current: curr }, '削除しました', state)
  }

  function undo() {
    if (!toast?.undo) return
    setState(toast.undo)
    save(toast.undo)
    setToast({ msg: '元に戻しました' })
  }

  return (
    <>
      <header className="top">
        <h1>写真アップロード</h1>
        <p className="sub">{isTouch ? '右横のボタンで撮影すると、そのまま設定されます' : '写真を選ぶか、ここにドラッグしてください'}</p>
      </header>

      <main
        className={`wrap${drag ? ' drag' : ''}`}
        onDragOver={(e) => {
          e.preventDefault()
          setDrag(true)
        }}
        onDragLeave={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget)) setDrag(false)
        }}
        onDrop={(e) => {
          e.preventDefault()
          setDrag(false)
          handleFiles(e.dataTransfer.files)
        }}
      >
        <section className="stage" aria-live="polite">
          {current ? (
            <figure>
              <img src={current.src} alt="設定中の写真" />
              <figcaption>
                <span className="tag">設定中</span>
                <span>{current.name}</span>
                <span className="meta">
                  {current.w}×{current.h} · {fmtDate(current.at)}
                </span>
              </figcaption>
            </figure>
          ) : (
            <button className="empty" onClick={() => (isTouch ? cameraRef : pickRef).current.click()}>
              <CameraIcon />
              <strong>まだ写真がありません</strong>
              <span>{isTouch ? 'タップして撮影' : 'クリックして選ぶ／ドラッグ＆ドロップ'}</span>
            </button>
          )}
          {busy && <div className="busy">読み込み中…</div>}
        </section>

        <div className="actions">
          {isTouch && (
            <button className="btn primary" onClick={() => cameraRef.current.click()} disabled={busy}>
              カメラで撮影
            </button>
          )}
          <button className={`btn${isTouch ? '' : ' primary'}`} onClick={() => pickRef.current.click()} disabled={busy}>
            {isTouch ? 'アルバムから選ぶ' : '写真を選ぶ'}
          </button>
        </div>

        {state.items.length > 0 && (
          <section className="history">
            <h2>アップロード履歴</h2>
            <p className="hint">タップで設定を切り替え（最大{MAX_ITEMS}枚まで、この端末のブラウザに保存）</p>
            <ul>
              {state.items.map((it) => (
                <li key={it.id} className={it.id === state.current ? 'on' : ''}>
                  <button className="thumb" onClick={() => select(it.id)} aria-label={`${it.name}を設定`}>
                    <img src={it.src} alt="" loading="lazy" />
                  </button>
                  <button className="del" onClick={() => remove(it.id)} aria-label={`${it.name}を削除`}>
                    ×
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}
        {drag && <div className="dropcover">ここにドロップ</div>}
      </main>

      {/* スマホ用：画面右横に固定したカメラボタン */}
      {isTouch && (
        <button className="side-cam" onClick={() => cameraRef.current.click()} disabled={busy} aria-label="カメラで撮影">
          <CameraIcon />
          <span>撮影</span>
        </button>
      )}

      {/* capture="environment" で背面カメラを直接起動 */}
      <input ref={cameraRef} type="file" accept="image/*" capture="environment" hidden onChange={onInput} />
      <input ref={pickRef} type="file" accept="image/*" multiple hidden onChange={onInput} />

      {toast && (
        <div className="toast" role="status">
          <span>{toast.msg}</span>
          {toast.undo && <button onClick={undo}>元に戻す</button>}
        </div>
      )}

      <footer className="foot">試作版：写真はサーバーには送られず、このブラウザ内だけに保存されます。</footer>
    </>
  )
}
