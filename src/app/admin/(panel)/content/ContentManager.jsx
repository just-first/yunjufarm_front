'use client'

import { useState } from 'react'
import { Flash, PageHead, Tabs } from '../_ui/ui.jsx'
import BannersTab from './BannersTab.jsx'
import FaqsTab from './FaqsTab.jsx'
import NoticesTab from './NoticesTab.jsx'
import PoliciesTab from './PoliciesTab.jsx'
import PopupsTab from './PopupsTab.jsx'
import SectionsTab from './SectionsTab.jsx'
import SurveysTab from './SurveysTab.jsx'

export default function ContentManager({ initial }) {
  const [tab, setTab] = useState('banners')
  const [banners, setBanners] = useState(initial.banners)
  const [popups, setPopups] = useState(initial.popups ?? [])
  const [sections, setSections] = useState(initial.homeSections)
  const [notices, setNotices] = useState(initial.notices)
  const [faqs, setFaqs] = useState(initial.faqs)
  const [policies, setPolicies] = useState(initial.policies)
  const [surveys, setSurveys] = useState(initial.surveys)
  const [flash, setFlash] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const changeTab = (next) => {
    setTab(next)
    setFlash('')
    setError('')
  }

  // 저장 요청을 보내고 결과 문구를 띄웁니다. fn은 성공 문구를 돌려줍니다. 성공하면 true
  const act = async (fn) => {
    setBusy(true)
    setFlash('')
    setError('')
    try {
      setFlash(await fn())
      return true
    } catch (e) {
      setError(e.message)
      return false
    } finally {
      setBusy(false)
    }
  }

  const tabProps = { act, busy, error }

  return (
    <>
      <PageHead title="콘텐츠 관리" desc="쇼핑몰 메인 화면(배너·팝업·섹션), 공지·FAQ, 정책 문서, 설문을 고칩니다." />
      {initial.dbError && (
        <p className="admin-mock" role="alert">
          <strong>콘텐츠를 불러오지 못했습니다.</strong> {initial.dbError}
        </p>
      )}

      <div className="admin-toolbar">
        <Tabs
          label="콘텐츠 종류"
          value={tab}
          onChange={changeTab}
          tabs={[
            { value: 'banners', label: '메인 배너', count: banners.length },
            { value: 'popups', label: '팝업', count: popups.length },
            { value: 'sections', label: '메인 섹션', count: sections.length },
            { value: 'notices', label: '공지', count: notices.length },
            { value: 'faqs', label: 'FAQ', count: faqs.length },
            { value: 'policies', label: '정책 페이지', count: policies.length },
            { value: 'surveys', label: '설문', count: surveys.length },
          ]}
        />
      </div>

      <Flash message={flash} />
      {error && (
        <p className="admin-mock" role="alert">
          {error}
        </p>
      )}

      {tab === 'banners' && <BannersTab banners={banners} setBanners={setBanners} {...tabProps} />}
      {tab === 'popups' && <PopupsTab popups={popups} setPopups={setPopups} dbError={initial.popupsError} {...tabProps} />}
      {tab === 'sections' && <SectionsTab sections={sections} setSections={setSections} {...tabProps} />}
      {tab === 'notices' && <NoticesTab notices={notices} setNotices={setNotices} {...tabProps} />}
      {tab === 'faqs' && <FaqsTab faqs={faqs} setFaqs={setFaqs} {...tabProps} />}
      {tab === 'policies' && <PoliciesTab policies={policies} setPolicies={setPolicies} setFlash={setFlash} dbError={initial.policiesError} />}
      {tab === 'surveys' && <SurveysTab surveys={surveys} setSurveys={setSurveys} {...tabProps} />}
    </>
  )
}
