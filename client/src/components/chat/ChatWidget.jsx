import { AnimatePresence, motion } from 'framer-motion'
import { Bot, Send, Sparkles, Trash2, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useApp } from '../../context/AppContext'
import { useLanguage } from '../../context/LanguageContext'
import { aiApi } from '../../services/api'
import { answerFromFaq } from '../../utils/faqMatcher'

export function ChatWidget() {
  const { t, lang } = useLanguage()
  const { chatOpen, setChatOpen } = useApp()
  const [input, setInput] = useState('')
  const [typing, setTyping] = useState(false)
  const [sourceMode, setSourceMode] = useState('faq_fallback')
  const [messages, setMessages] = useState([])
  const endRef = useRef(null)

  useEffect(() => {
    if (messages.length === 0) {
      setMessages([{ id: 'welcome', role: 'assistant', text: t.chat.greeting }])
    }
  }, [t.chat.greeting, messages.length])

  useEffect(() => {
    if (chatOpen) {
      endRef.current?.scrollIntoView({ behavior: 'smooth' })
      aiApi
        .status()
        .then((res) => {
          if (res?.mode) setSourceMode(res.mode)
        })
        .catch(() => setSourceMode('faq_fallback'))
    }
  }, [messages, typing, chatOpen])

  const clearChat = () => {
    setMessages([{ id: `welcome-${Date.now()}`, role: 'assistant', text: t.chat.greeting }])
  }

  const sendMessage = async (textRaw) => {
    const text = (textRaw ?? input).trim()
    if (!text || typing) return
    setInput('')

    const userMsg = { id: `u-${Date.now()}`, role: 'user', text }
    const historySnapshot = messages
      .filter((m) => m.id !== 'welcome')
      .slice(-6)
      .map((m) => ({ role: m.role, text: m.text }))

    setMessages((prev) => [...prev, userMsg])
    setTyping(true)

    try {
      const data = await aiApi.chat({ message: text, lang, history: historySnapshot })
      if (data?.source === 'gemini') setSourceMode('gemini')
      setMessages((prev) => [
        ...prev,
        { id: `b-${Date.now() + 1}`, role: 'assistant', text: data.reply, source: data.source },
      ])
    } catch {
      // Seamless bilingual local FAQ fallback when API is unreachable
      const replyText = answerFromFaq(text, lang)
      setMessages((prev) => [
        ...prev,
        { id: `b-${Date.now() + 1}`, role: 'assistant', text: replyText, source: 'faq_fallback' },
      ])
    } finally {
      setTyping(false)
    }
  }

  const extraPrompts =
    lang === 'te'
      ? [
          'నా ఆర్డర్ ఎక్కడ ఉంది?',
          'B&W మరియు కలర్ ధరలు?',
          'డాక్యుమెంట్ ఎలా అప్‌లోడ్ చేయాలి?',
          'ఆర్డర్ ఎలా రద్దు చేయాలి?',
        ]
      : [
          'Where is my order?',
          'B&W and colour rates?',
          'How to upload PDF?',
          'How to cancel an order?',
        ]

  return (
    <>
      {/* Desktop Floating Launcher */}
      <motion.button
        type="button"
        onClick={() => setChatOpen((o) => !o)}
        whileHover={{ scale: 1.05 }}
        whileTap={{ scale: 0.94 }}
        aria-label={t.chat.openLabel}
        className="hidden md:flex fixed bottom-6 right-6 z-[60] items-center gap-2.5 pl-4 pr-5 py-3 rounded-full bg-blue-600 text-white shadow-xl shadow-blue-700/30 hover:bg-blue-700 transition-colors cursor-pointer"
      >
        {chatOpen ? <X className="w-5 h-5" /> : <Sparkles className="w-5 h-5" />}
        <span className="text-sm font-bold">{t.nav.aiHelp}</span>
      </motion.button>

      {/* Drawer Panel */}
      <AnimatePresence>
        {chatOpen && (
          <motion.div
            initial={{ opacity: 0, y: 20, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.96 }}
            transition={{ type: 'spring', stiffness: 400, damping: 32 }}
            className="fixed bottom-20 md:bottom-24 right-3 left-3 sm:left-auto md:right-6 z-[60] sm:w-[375px] bg-white rounded-3xl border border-slate-200 shadow-2xl shadow-slate-900/15 overflow-hidden flex flex-col max-h-[72vh]"
            role="dialog"
            aria-label={t.chat.title}
          >
            {/* Header */}
            <div className="bg-blue-600 text-white px-5 py-4 flex items-center justify-between gap-2">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-white/20 flex items-center justify-center shrink-0">
                  <Bot className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h3 className="font-bold text-sm leading-tight truncate">{t.chat.title}</h3>
                  <p className="text-[11px] text-blue-100 truncate">
                    {sourceMode === 'gemini'
                      ? lang === 'te'
                        ? 'Gemini AI + ఆర్డర్ సహాయం'
                        : 'Gemini AI + Order Support'
                      : lang === 'te'
                        ? 'తక్షణ FAQ + ఆర్డర్ సహాయం'
                        : 'Instant FAQ + Order Support'}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={clearChat}
                  className="p-1.5 rounded-xl hover:bg-white/15 cursor-pointer"
                  aria-label={lang === 'te' ? 'చాట్ క్లియర్ చేయండి' : 'Clear chat'}
                  title={lang === 'te' ? 'చాట్ క్లియర్ చేయండి' : 'Clear chat'}
                >
                  <Trash2 className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setChatOpen(false)}
                  className="p-1.5 rounded-xl hover:bg-white/15 cursor-pointer"
                  aria-label="Close assistant"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Messages */}
            <div className="flex-1 overflow-y-auto px-4 py-4 space-y-3 bg-slate-50/70">
              {messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-xs sm:text-sm leading-relaxed whitespace-pre-line ${
                      msg.role === 'user'
                        ? 'bg-blue-600 text-white rounded-br-sm'
                        : 'bg-white text-slate-800 border border-slate-200/80 rounded-bl-sm shadow-2xs'
                    }`}
                  >
                    {msg.text}
                  </div>
                </div>
              ))}

              {/* Typing indicator */}
              {typing && (
                <div className="flex justify-start">
                  <div className="bg-white border border-slate-200/80 rounded-2xl rounded-bl-sm px-4 py-3 inline-flex items-center gap-1.5 shadow-2xs">
                    {[0, 1, 2].map((dot) => (
                      <motion.span
                        key={dot}
                        animate={{ y: [0, -4, 0], opacity: [0.4, 1, 0.4] }}
                        transition={{ duration: 0.9, repeat: Infinity, delay: dot * 0.16 }}
                        className="w-1.5 h-1.5 rounded-full bg-blue-600"
                      />
                    ))}
                  </div>
                </div>
              )}
              <div ref={endRef} />
            </div>

            {/* Quick Prompts */}
            <div className="px-3 pt-2.5 pb-1.5 bg-white border-t border-slate-100 flex gap-1.5 overflow-x-auto">
              {extraPrompts.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => sendMessage(prompt)}
                  className="shrink-0 px-2.5 py-1 rounded-full bg-blue-50 hover:bg-blue-100 text-blue-800 text-[11px] font-semibold border border-blue-200/70 cursor-pointer transition-colors"
                >
                  {prompt}
                </button>
              ))}
            </div>

            {/* Input */}
            <form
              onSubmit={(e) => {
                e.preventDefault()
                sendMessage()
              }}
              className="p-3 bg-white border-t border-slate-100 flex items-center gap-2"
            >
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder={t.chat.placeholder}
                className="flex-1 min-w-0 bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:bg-white outline-none"
              />
              <button
                type="submit"
                disabled={typing}
                aria-label={t.chat.send}
                className="w-10 h-10 rounded-xl bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50 flex items-center justify-center shrink-0 cursor-pointer transition-colors"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  )
}
