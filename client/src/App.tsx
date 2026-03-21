import { useState } from 'react'
import { Button, Upload, message, Card, Typography, Space, Alert } from 'antd'
import { UploadOutlined, FileExcelOutlined, FilePdfOutlined, DownloadOutlined } from '@ant-design/icons'
import type { UploadFile } from 'antd'
import FileStatusList from './components/FileStatusList'

const { Title, Text } = Typography

// Frontend-local type definitions (project convention: no shared package)

interface POItem {
  货号: string
  PO走货期: string
  数量: number
  factoryCode: string
  外箱: number | null
}

interface POData {
  tomyPO: string
  customerPO: string
  handleBy: string
  customerName: string
  destCountry: string
  items: POItem[]
  sourceFile: string
}

interface FileResult {
  filename: string
  status: 'done' | 'error'
  data: POData | null
  error?: string
}

interface ScheduleResult {
  filename: string
  status: 'done' | 'error'
  rowCount: number
  error?: string
}

interface ReconciliationSummary {
  matchedCount: number
  unmatchedCount: number
  ambiguousCount: number
  mismatchedFieldCount: number
  errors: string[]
}

interface ProcessResponse {
  files: FileResult[]
  schedule: ScheduleResult | null
  reconciliation?: ReconciliationSummary
  outputReady?: boolean
  sessionId?: string
}

function App() {
  const [poFiles, setPoFiles] = useState<UploadFile[]>([])
  const [scheduleFile, setScheduleFile] = useState<UploadFile[]>([])
  const [loading, setLoading] = useState(false)
  const [downloading, setDownloading] = useState(false)
  const [result, setResult] = useState<ProcessResponse | null>(null)
  const [error, setError] = useState<string | null>(null)

  const handleSubmit = async () => {
    if (poFiles.length === 0) {
      message.warning('请选择PO PDF文件')
      return
    }
    if (scheduleFile.length === 0) {
      message.warning('请选择排期Excel文件')
      return
    }

    setLoading(true)
    setResult(null)
    setError(null)

    const formData = new FormData()
    const poNames: string[] = []
    poFiles.forEach((file) => {
      if (file.originFileObj) {
        formData.append('pos', file.originFileObj)
        poNames.push(file.originFileObj.name)
      }
    })
    formData.append('poNames', JSON.stringify(poNames))
    if (scheduleFile[0]?.originFileObj) {
      formData.append('schedule', scheduleFile[0].originFileObj)
      formData.append('scheduleName', scheduleFile[0].originFileObj.name)
    }

    try {
      const response = await fetch('/api/process', {
        method: 'POST',
        body: formData,
      })
      if (!response.ok) {
        throw new Error(`服务器返回错误: ${response.status} ${response.statusText}`)
      }
      const data = (await response.json()) as ProcessResponse
      setResult(data)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unknown error')
    } finally {
      setLoading(false)
    }
  }

  const handleDownload = async () => {
    if (!result?.sessionId) return
    setDownloading(true)
    try {
      const response = await fetch(`/api/download/${result.sessionId}`)
      if (!response.ok) {
        throw new Error(`下载失败: ${response.status} ${response.statusText}`)
      }
      const blob = await response.blob()
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = 'reconciliation_result.xlsx'
      a.click()
      URL.revokeObjectURL(url)
    } catch (err) {
      message.error(err instanceof Error ? err.message : '下载失败')
    } finally {
      setDownloading(false)
    }
  }

  // Compute summary stats
  const successCount = result?.files.filter((f) => f.status === 'done').length ?? 0
  const errorCount = result?.files.filter((f) => f.status === 'error').length ?? 0
  const totalCount = result?.files.length ?? 0

  const reconciliation = result?.reconciliation

  return (
    <div style={{ maxWidth: 800, margin: '40px auto', padding: '0 20px' }}>
      <Title level={2} style={{ textAlign: 'center' }}>
        TOMY 排期核对系统
      </Title>

      <Space direction="vertical" size="large" style={{ width: '100%' }}>
        <Card title="PO 文件 (PDF)" size="small">
          <Upload
            multiple
            accept=".pdf"
            beforeUpload={() => false}
            fileList={poFiles}
            onChange={({ fileList }) => setPoFiles(fileList)}
          >
            <Button icon={<FilePdfOutlined />}>选择 PO 文件</Button>
          </Upload>
        </Card>

        <Card title="排期表 (Excel)" size="small">
          <Upload
            accept=".xlsx,.xls"
            maxCount={1}
            beforeUpload={() => false}
            fileList={scheduleFile}
            onChange={({ fileList }) => setScheduleFile(fileList)}
          >
            <Button icon={<FileExcelOutlined />}>选择排期表</Button>
          </Upload>
        </Card>

        <Button
          type="primary"
          icon={<UploadOutlined />}
          onClick={handleSubmit}
          loading={loading}
          size="large"
          block
        >
          上传并核对
        </Button>

        {result && (
          <Space direction="vertical" size="middle" style={{ width: '100%' }}>
            <Text>
              共处理 <Text strong>{totalCount}</Text> 个PO文件，成功{' '}
              <Text strong style={{ color: successCount > 0 ? '#52c41a' : undefined }}>
                {successCount}
              </Text>{' '}
              个，失败{' '}
              <Text strong style={{ color: errorCount > 0 ? '#ff4d4f' : undefined }}>
                {errorCount}
              </Text>{' '}
              个
            </Text>

            {reconciliation && (
              <Card
                size="small"
                title="核对结果"
                style={{ background: '#f6ffed', borderColor: '#b7eb8f' }}
              >
                <Space direction="vertical" size="small">
                  <Text>
                    核对完成:{' '}
                    <Text strong style={{ color: '#52c41a' }}>
                      {reconciliation.matchedCount}
                    </Text>{' '}
                    项匹配，{' '}
                    <Text strong style={{ color: reconciliation.mismatchedFieldCount > 0 ? '#fa8c16' : undefined }}>
                      {reconciliation.mismatchedFieldCount}
                    </Text>{' '}
                    个字段不匹配，{' '}
                    <Text strong style={{ color: reconciliation.unmatchedCount > 0 ? '#ff4d4f' : undefined }}>
                      {reconciliation.unmatchedCount}
                    </Text>{' '}
                    项未找到
                  </Text>
                  {reconciliation.ambiguousCount > 0 && (
                    <Text type="warning">
                      {reconciliation.ambiguousCount} 个货号存在重复（已跳过）
                    </Text>
                  )}
                  {reconciliation.errors.map((e, i) => (
                    <Text key={i} type="danger">
                      {e}
                    </Text>
                  ))}
                </Space>
              </Card>
            )}

            {result.outputReady && (
              <Button
                type="default"
                icon={<DownloadOutlined />}
                onClick={handleDownload}
                loading={downloading}
                size="large"
                block
              >
                下载核对结果
              </Button>
            )}

            <FileStatusList files={result.files} schedule={result.schedule} />
          </Space>
        )}

        {error && <Alert message="错误" description={error} type="error" />}
      </Space>
    </div>
  )
}

export default App
