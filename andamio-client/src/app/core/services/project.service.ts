
import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { Project, ProjectFormData } from '../models/project.model';
import { ApiResponse } from '../models/api-response.model';
import { environment } from '../../../environments/environment';

export interface ProjectStats {
  total: number;
  activo: number;
  pausado: number;
  finalizado: number;
  cancelado: number;
}

export interface AcceptQuoteResponse {
  requiresProjectData: boolean;
  message?: string;
  success: boolean;
  data?: CreateProjectResponse;
}

export interface CreateProjectResponse {
  projectId: number;
  created: boolean;
  outcome: 'created' | 'updated' | 'unchanged';
}

@Injectable({
  providedIn: 'root'
})
export class ProjectService {
  private http = inject(HttpClient);
  private apiUrl = `${environment.apiUrl}/projects`;

  acceptQuote(quoteId: number): Observable<AcceptQuoteResponse> {
    return this.http.post<AcceptQuoteResponse>(
      `${this.apiUrl}/accept-quote/${quoteId}`,
      {}
    );
  }

  createFromQuote(quoteId: number, data: ProjectFormData): Observable<ApiResponse<CreateProjectResponse>> {
    return this.http.post<ApiResponse<CreateProjectResponse>>(
      `${this.apiUrl}/from-quote/${quoteId}`,
      data
    );
  }

  getProjects(): Observable<ApiResponse<Project[]>> {
    return this.http.get<ApiResponse<Project[]>>(this.apiUrl);
  }

  getProjectById(id: number): Observable<ApiResponse<Project>> {
    return this.http.get<ApiResponse<Project>>(`${this.apiUrl}/${id}`);
  }

  updateProject(id: number, data: Partial<ProjectFormData>): Observable<ApiResponse<unknown>> {
    return this.http.put<ApiResponse<unknown>>(`${this.apiUrl}/${id}`, data);
  }

  getProjectStats(): Observable<ApiResponse<ProjectStats>> {
    return this.http.get<ApiResponse<ProjectStats>>(`${this.apiUrl}/count`);
  }
}
