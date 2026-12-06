export interface EmailAnalysisResponse {
  risk_level: 'low' | 'medium' | 'high' | 'critical';
  score: number;
  reasons: string[];
  details?: Record<string, unknown>;
}

class ToolsClient {
  private baseURL: string;

  constructor() {
    this.baseURL = process.env.TOOLS_SERVICE_URL || 'http://localhost:8001';
  }

  async analyzeEmailHeader(rawHeader: string): Promise<EmailAnalysisResponse> {
    const response = await fetch(`${this.baseURL}/email/analyze`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        raw_header: rawHeader,
      }),
    });

    if (!response.ok) {
      throw new Error(`Tools service error: ${response.statusText}`);
    }

    return (await response.json()) as EmailAnalysisResponse;
  }
}

export const toolsClient = new ToolsClient();