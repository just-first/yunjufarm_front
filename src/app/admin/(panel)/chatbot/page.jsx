import { connection } from 'next/server'
import { getChatbot } from '@/lib/admin/repo.js'
import ChatbotManager from './ChatbotManager.jsx'
import './chatbot.css'

export const metadata = { title: '챗봇 관리' }

export default async function AdminChatbotPage() {
  // 상담 기록은 계속 쌓이므로 빌드 때 미리 만들지 않고 열 때마다 읽습니다.
  await connection()
  const chatbot = await getChatbot()

  return <ChatbotManager initial={chatbot} />
}
