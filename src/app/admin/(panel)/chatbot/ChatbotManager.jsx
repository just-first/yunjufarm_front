'use client'

import { useState } from 'react'
import { num } from '../_ui/format.js'
import { Flash, PageHead, StatRow, Tabs } from '../_ui/ui.jsx'
import CacheTab from './CacheTab.jsx'
import KnowledgeTab from './KnowledgeTab.jsx'
import LogsTab from './LogsTab.jsx'
import QuickButtonsTab from './QuickButtonsTab.jsx'

export default function ChatbotManager({ initial }) {
  const [tab, setTab] = useState('logs')
  const [logs] = useState(initial.logs)
  const [cached, setCached] = useState(initial.cachedAnswers)
  const [knowledge, setKnowledge] = useState(initial.knowledge)
  const [buttons, setButtons] = useState(initial.quickButtons)
  const [flash, setFlash] = useState('')

  const failed = logs.filter((l) => l.result === 'failed').length
  const unhelpful = logs.filter((l) => l.result === 'unhelpful').length

  return (
    <>
      <PageHead
        title="챗봇 관리"
        desc="답을 못 했거나 도움이 안 된 대화를 확인하고, 캐시 답변·공통 지식·빠른 버튼을 고칩니다."
      />
      {initial.dbError ? (
        <p className="admin-mock" role="alert">
          <strong>대화 로그·캐시 답변을 불러오지 못했습니다.</strong> {initial.dbError}
        </p>
      ) : (
        <p className="admin-mock">
          대화 로그·캐시 답변은 실제 데이터(Supabase)입니다. 공통 지식·빠른 버튼은 아직 <strong>목데이터</strong>라
          새로고침하면 처음 상태로 돌아갑니다.
        </p>
      )}

      <StatRow
        stats={[
          { label: '최근 대화', value: `${logs.length}건` },
          { label: '답변 실패', value: `${failed}건`, tone: failed > 0 ? 'red' : undefined },
          { label: '도움 안 됨', value: `${unhelpful}건`, tone: unhelpful > 0 ? 'orange' : undefined },
          {
            label: '캐시 답변',
            value: `${cached.length}개`,
            hint: `누적 사용 ${num(cached.reduce((sum, c) => sum + c.hits, 0))}회`,
          },
        ]}
      />

      <div className="admin-toolbar">
        <Tabs
          label="챗봇 관리 메뉴"
          value={tab}
          onChange={setTab}
          tabs={[
            { value: 'logs', label: '대화 로그', count: logs.length },
            { value: 'cache', label: '캐시 답변', count: cached.length },
            { value: 'knowledge', label: '공통 지식', count: knowledge.length },
            { value: 'buttons', label: '빠른 버튼', count: buttons.length },
          ]}
        />
      </div>

      <Flash message={flash} />

      {tab === 'logs' && <LogsTab logs={logs} cached={cached} setCached={setCached} setFlash={setFlash} />}
      {tab === 'cache' && <CacheTab cached={cached} setCached={setCached} setFlash={setFlash} />}
      {tab === 'knowledge' && <KnowledgeTab knowledge={knowledge} setKnowledge={setKnowledge} setFlash={setFlash} />}
      {tab === 'buttons' && <QuickButtonsTab buttons={buttons} setButtons={setButtons} setFlash={setFlash} />}
    </>
  )
}
