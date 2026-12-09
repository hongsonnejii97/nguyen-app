import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, describe, expect, it, vi } from 'vitest'
import App from './App'

// Ensure React testing act environment is recognized in happy-dom
;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

describe('App UI integration', () => {
  let container: HTMLDivElement | null = null

  afterEach(() => {
    if (container) {
      container.remove()
      container = null
    }
    vi.restoreAllMocks()
  })

  it('renders upload workspace, loads sample Excel, filters rows, and triggers export without errors', async () => {
    container = document.createElement('div')
    document.body.appendChild(container)
    const root = createRoot(container)

    await act(async () => {
      root.render(<App />)
    })

    // Initial screen shows module title and upload zone
    expect(container.textContent).toContain('Xử lý trùng Máy công cụ')
    expect(container.textContent).toContain('Dùng dữ liệu mẫu để thử')

    // Click "Dùng dữ liệu mẫu để thử"
    const sampleBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Dùng dữ liệu mẫu để thử'),
    )
    expect(sampleBtn).toBeTruthy()

    await act(async () => {
      sampleBtn!.click()
    })

    // File loaded & auto-detected row 3, col B & col H
    expect(container.textContent).toContain('bao_cao_loi_may_cong_cu_mau.xlsx')
    expect(container.textContent).toContain('Tự động nhận diện: Dòng tiêu đề 3 • Cột B & Cột H')
    expect(container.textContent).toContain('57.1%')

    // Preview shows cleared badge on matching rows
    expect(container.textContent).toContain('Đã xóa')
    expect(container.textContent).toContain('Máy bổ chạp')
    expect(container.textContent).toContain('Đóng gói')

    // Switch filter tab to "Giữ nguyên"
    const keptTab = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.startsWith('Giữ nguyên'),
    )
    expect(keptTab).toBeTruthy()
    await act(async () => {
      keptTab!.click()
    })

    const tableRowsAfterFilter = container.querySelectorAll('tbody tr')
    expect(tableRowsAfterFilter.length).toBe(6)

    // Toggle full 21-column view
    const fullColsBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Đủ 21 cột'),
    )
    expect(fullColsBtn).toBeTruthy()
    await act(async () => {
      fullColsBtn!.click()
    })
    expect(container.querySelectorAll('thead th').length).toBe(23) // Dòng + Trạng thái + 21 cols

    // Test export button triggers download and displays success notice
    const createObjectURLSpy = vi
      .spyOn(URL, 'createObjectURL')
      .mockReturnValue('blob:mock-xlsx')
    const revokeObjectURLSpy = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {})
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})

    const exportBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Tải xuống Excel đã xử lý'),
    )
    expect(exportBtn).toBeTruthy()

    await act(async () => {
      exportBtn!.click()
      await new Promise((resolve) => setTimeout(resolve, 100))
    })

    expect(createObjectURLSpy).toHaveBeenCalledTimes(1)
    expect(clickSpy).toHaveBeenCalledTimes(1)
    expect(container.textContent).toContain(
      'Đã tải xuống "bao_cao_loi_may_cong_cu_mau_da_xu_ly.xlsx"',
    )

    // Switch sidebar menu to Module 02: Scan tài liệu sang PDF
    const scannerMenuBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Scan tài liệu sang PDF'),
    )
    expect(scannerMenuBtn).toBeTruthy()
    await act(async () => {
      scannerMenuBtn!.click()
    })

    expect(container.textContent).toContain('Module 02')
    expect(container.textContent).toContain(
      'Tải ảnh chụp tài liệu lên để scan siêu nét sang PDF',
    )
    expect(container.textContent).toContain('Dùng ảnh tài liệu mẫu để thử')

    revokeObjectURLSpy.mockRestore()
    await act(async () => {
      root.unmount()
    })
  })
})
