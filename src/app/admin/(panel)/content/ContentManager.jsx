'use client'

import { useState } from 'react'
import { Flash, MockNotice, PageHead, Tabs } from '../_ui/ui.jsx'
import BannersTab from './BannersTab.jsx'
import FaqsTab from './FaqsTab.jsx'
import NoticesTab from './NoticesTab.jsx'
import PoliciesTab from './PoliciesTab.jsx'
import SectionsTab from './SectionsTab.jsx'
import SurveysTab from './SurveysTab.jsx'

export default function ContentManager({ initial }) {
  const [tab, setTab] = useState('banners')
  const [banners, setBanners] = useState(initial.banners)
  const [sections, setSections] = useState(initial.homeSections)
  const [notices, setNotices] = useState(initial.notices)
  const [faqs, setFaqs] = useState(initial.faqs)
  const [policies, setPolicies] = useState(initial.policies)
  const [surveys, setSurveys] = useState(initial.surveys)
  const [flash, setFlash] = useState('')

  const changeTab = (next) => {
    setTab(next)
    setFlash('')
  }

  return (
    <>
      <PageHead title="콘텐츠 관리" desc="쇼핑몰 메인 화면, 공지·FAQ, 정책 문서, 설문을 고칩니다." />
      <MockNotice />

      <div className="admin-toolbar">
        <Tabs
          label="콘텐츠 종류"
          value={tab}
          onChange={changeTab}
          tabs={[
            { value: 'banners', label: '메인 배너', count: banners.length },
            { value: 'sections', label: '메인 섹션', count: sections.length },
            { value: 'notices', label: '공지', count: notices.length },
            { value: 'faqs', label: 'FAQ', count: faqs.length },
            { value: 'policies', label: '정책 페이지', count: policies.length },
            { value: 'surveys', label: '설문', count: surveys.length },
          ]}
        />
      </div>

      <Flash message={flash} />

      {tab === 'banners' && <BannersTab banners={banners} setBanners={setBanners} setFlash={setFlash} />}
      {tab === 'sections' && <SectionsTab sections={sections} setSections={setSections} setFlash={setFlash} />}
      {tab === 'notices' && <NoticesTab notices={notices} setNotices={setNotices} setFlash={setFlash} />}
      {tab === 'faqs' && <FaqsTab faqs={faqs} setFaqs={setFaqs} setFlash={setFlash} />}
      {tab === 'policies' && <PoliciesTab policies={policies} setPolicies={setPolicies} setFlash={setFlash} dbError={initial.policiesError} />}
      {tab === 'surveys' && <SurveysTab surveys={surveys} setSurveys={setSurveys} setFlash={setFlash} />}
    </>
  )
}
