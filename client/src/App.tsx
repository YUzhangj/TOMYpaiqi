import { useState } from 'react'
import { Button, Upload, message, Card, Typography, Space, Alert } from 'antd'
import { UploadOutlined, FileExcelOutlined, FilePdfOutlined } from '@ant-design/icons'
import type { UploadFile } from 'antd'
import FileStatusList from './components/FileStatusList'

const { Title, Text } = Typography

// Frontend-local ProcessResponse type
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

interface ProcessResponse {
  files: FileResult[]
  schedule: ScheduleResult | null
}

function App() {
  const [poFiles, setPoFiles] = useState<UploadFile[]>([])
  const [scheduleFile, setScheduleFile] = useState<UploadFile[]>([])
  const [loading, setLoading] = useState(false)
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

  // Compute summary stats
  const successCount = result?.files.filter((f) => f.status === 'done').length ?? 0
  const errorCount = result?.files.filter((f) => f.status === 'error').length ?? 0
  const totalCount = result?.files.length ?? 0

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
            <FileStatusList files={result.files} schedule={result.schedule} />
          </Space>
        )}

        {error && <Alert message="错误" description={error} type="error" />}
      </Space>
    </div>
  )
}

export default App
