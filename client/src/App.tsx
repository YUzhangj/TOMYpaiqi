import { useState } from 'react'
import { Button, Upload, message, Card, Typography, Space, Alert } from 'antd'
import { UploadOutlined, FileExcelOutlined, FilePdfOutlined } from '@ant-design/icons'
import type { UploadFile } from 'antd'

const { Title } = Typography

function App() {
  const [poFiles, setPoFiles] = useState<UploadFile[]>([])
  const [scheduleFile, setScheduleFile] = useState<UploadFile[]>([])
  const [loading, setLoading] = useState(false)
  const [result, setResult] = useState<string | null>(null)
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
    poFiles.forEach((file) => {
      if (file.originFileObj) {
        formData.append('pos', file.originFileObj)
      }
    })
    if (scheduleFile[0]?.originFileObj) {
      formData.append('schedule', scheduleFile[0].originFileObj)
    }

    try {
      const response = await fetch('/api/process', {
        method: 'POST',
        body: formData,
      })
      const data = await response.json()
      setResult(JSON.stringify(data, null, 2))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unknown error')
    } finally {
      setLoading(false)
    }
  }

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
          <Alert
            message="处理结果"
            description={<pre style={{ margin: 0 }}>{result}</pre>}
            type="success"
          />
        )}

        {error && (
          <Alert message="错误" description={error} type="error" />
        )}
      </Space>
    </div>
  )
}

export default App
