import { DocumentScannerModule } from './document-scanner/DocumentScannerModule'
import { MachineDedupModule } from './machine-dedup/MachineDedupModule'
import type { AppModuleDefinition } from './types'

export const APP_MODULES: AppModuleDefinition[] = [
  {
    id: 'machine-dedup',
    moduleCode: 'Module 01',
    name: 'Xử lý trùng Máy công cụ',
    shortName: 'Trùng Máy công cụ',
    description:
      'Tải lên file Excel báo cáo lỗi sản xuất; tự động xóa dữ liệu ở cột Máy công cụ nếu trùng với cột Máy công cụ phát sinh lỗi.',
    category: 'Làm sạch dữ liệu Excel',
    badge: 'Đang hoạt động',
    iconName: 'table-clean',
    headerHint: {
      parts: [
        { text: 'Máy công cụ', tone: 'rose' },
        { text: '=' },
        { text: 'Máy công cụ phát sinh lỗi', tone: 'blue' },
        { text: '→', tone: 'muted' },
        { text: 'Xóa ô Máy công cụ', tone: 'strong' },
      ],
    },
    component: MachineDedupModule,
  },
  {
    id: 'document-scanner',
    moduleCode: 'Module 02',
    name: 'Scan tài liệu sang PDF',
    shortName: 'Scan sang PDF',
    description:
      'Tải ảnh chụp tài liệu lên để tự động kéo phẳng 4 góc, khử bóng đổ, làm nét chữ sắc cạnh và xuất file PDF nhiều trang chuẩn in A4.',
    category: 'Scan & Chuyển đổi PDF',
    badge: 'Mới',
    iconName: 'scan-pdf',
    headerHint: {
      parts: [
        { text: 'Ảnh chụp tài liệu', tone: 'blue' },
        { text: '→', tone: 'muted' },
        { text: 'Khử bóng & Làm nét', tone: 'emerald' },
        { text: '→', tone: 'muted' },
        { text: 'PDF chuẩn A4 (300 DPI)', tone: 'strong' },
      ],
    },
    component: DocumentScannerModule,
  },
]
