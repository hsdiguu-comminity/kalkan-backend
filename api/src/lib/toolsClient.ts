import axios from 'axios';

const TOOLS_SERVICE_URL = process.env.TOOLS_SERVICE_URL || 'http://localhost:8001';

export interface RiskResult {
  risk_level: 'Düşük' | 'Orta' | 'Yüksek' | 'Kritik' | 'Bilinmiyor';
  reasons: string[];
  details?: Record<string, any>;
}

export const toolsClient = {
  async analyzeEmailHeader(rawHeaders: string): Promise<RiskResult> {
    const response = await axios.post<RiskResult>(
      `${TOOLS_SERVICE_URL}/email-header/analyze`,
      { raw_headers: rawHeaders },
      { timeout: 5000 }
    );
    return response.data;
  }
};