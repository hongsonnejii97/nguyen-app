import { Eraser, Layers, Lock, Menu, ScanLine, X } from 'lucide-react'
import { useState } from 'react'
import { APP_MODULES } from './modules/registry'
import type { AppModuleDefinition } from './modules/types'

function renderModuleIcon(iconName: AppModuleDefinition['iconName']) {
  switch (iconName) {
    case 'table-clean':
      return <Eraser className="h-4 w-4" />
    case 'scan-pdf':
      return <ScanLine className="h-4 w-4" />
    default:
      return <Layers className="h-4 w-4" />
  }
}

function hintToneClass(tone?: 'rose' | 'blue' | 'emerald' | 'strong' | 'muted'): string {
  switch (tone) {
    case 'rose':
      return 'font-semibold text-rose-700'
    case 'blue':
      return 'font-semibold text-blue-700'
    case 'emerald':
      return 'font-semibold text-emerald-700'
    case 'strong':
      return 'font-semibold text-slate-900'
    case 'muted':
      return 'text-slate-400'
    default:
      return 'text-slate-600'
  }
}

export default function App() {
  const [activeModuleId, setActiveModuleId] = useState(APP_MODULES[0].id)
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)

  const activeModule =
    APP_MODULES.find((mod) => mod.id === activeModuleId) ?? APP_MODULES[0]
  const ActiveComponent = activeModule.component

  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-900">
      {/* Mobile overlay */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-900/40 backdrop-blur-[1px] lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* Left Modular Navigation Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-68 flex-col border-r border-slate-200 bg-white transition-transform duration-200 lg:static lg:translate-x-0 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex h-16 items-center justify-between border-b border-slate-100 px-5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-900 text-white shadow-xs">
              <Layers className="h-4.5 w-4.5" />
            </div>
            <div>
              <div className="text-sm font-bold tracking-tight text-slate-900">
                Nguyen Data
              </div>
              <div className="text-[11px] text-slate-500">Excel &amp; Scan Tài liệu</div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            aria-label="Đóng thanh điều hướng"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 lg:hidden"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="flex-1 space-y-5 overflow-y-auto px-3.5 py-5">
          <div>
            <div className="px-2.5 text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
              Module chức năng ({APP_MODULES.length})
            </div>
            <div className="mt-2 space-y-1.5">
              {APP_MODULES.map((mod) => {
                const isActive = mod.id === activeModule.id
                return (
                  <button
                    key={mod.id}
                    type="button"
                    onClick={() => {
                      setActiveModuleId(mod.id)
                      setMobileMenuOpen(false)
                    }}
                    className={`group flex w-full items-start gap-3 rounded-xl px-3 py-2.5 text-left transition ${
                      isActive
                        ? 'bg-blue-50/90 text-blue-900 ring-1 ring-blue-200/80'
                        : 'text-slate-600 hover:bg-slate-100/80 hover:text-slate-900'
                    }`}
                  >
                    <span
                      className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                        isActive
                          ? 'bg-blue-600 text-white shadow-2xs'
                          : 'bg-slate-100 text-slate-500 group-hover:bg-white'
                      }`}
                    >
                      {renderModuleIcon(mod.iconName)}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="truncate text-xs font-semibold">{mod.name}</span>
                      </div>
                      <div className="mt-0.5 text-[11px] text-slate-500">{mod.category}</div>
                    </div>
                  </button>
                )
              })}
            </div>
          </div>
        </nav>

        <div className="border-t border-slate-100 p-4">
          <div className="rounded-xl bg-slate-50 p-3 ring-1 ring-slate-200/70">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
              <Lock className="h-3.5 w-3.5 text-emerald-600" />
              Bảo mật 100% cục bộ
            </div>
            <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
              Toàn bộ file Excel và ảnh tài liệu được xử lý trực tiếp trên trình duyệt của bạn,
              không gửi dữ liệu lên máy chủ ngoài.
            </p>
          </div>
        </div>
      </aside>

      {/* Main Workspace */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 border-b border-slate-200/90 bg-white/90 backdrop-blur-md">
          <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3.5 sm:px-6 lg:px-8">
            <div className="flex min-w-0 items-center gap-3">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                aria-label="Mở menu module"
                className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
              >
                <Menu className="h-4.5 w-4.5" />
              </button>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h1 className="truncate text-lg font-bold tracking-tight text-slate-900">
                    {activeModule.name}
                  </h1>
                  <span className="hidden rounded-full bg-blue-50 px-2.5 py-0.5 text-[11px] font-semibold text-blue-700 ring-1 ring-blue-200/70 sm:inline-flex">
                    {activeModule.moduleCode}
                  </span>
                </div>
                <p className="mt-0.5 truncate text-xs text-slate-500">
                  {activeModule.description}
                </p>
              </div>
            </div>

            {activeModule.headerHint && (
              <div className="hidden shrink-0 items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-[11px] text-slate-600 xl:flex">
                {activeModule.headerHint.parts.map((part, index) => (
                  <span key={index} className={hintToneClass(part.tone)}>
                    {part.text}
                  </span>
                ))}
              </div>
            )}
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8">
          <ActiveComponent />
        </main>
      </div>
    </div>
  )
}
