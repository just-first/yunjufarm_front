import { requireAdmin } from '@/lib/admin/dal.js'
import { getChatbot } from '@/lib/admin/repo.js'
import ChatbotManager from './ChatbotManager.jsx'
import './chatbot.css'

export const metadata = { title: '챗봇 관리' }

export default async function AdminChatbotPage() {
  await requireAdmin()
  const chatbot = await getChatbot()

  return <ChatbotManager initial={chatbot} />
}
