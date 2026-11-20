import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  UserListResponseDto,
  UserSummaryDto,
  SectionMetadataDto,
  CreateUserRequest,
  UpdateUserRequest
} from '../models/users.models';

@Injectable({
  providedIn: 'root'
})
export class UsersService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiBaseUrl}/users`;

  getUsers(searchTerm?: string, isActive?: boolean, page: number = 1, pageSize: number = 50): Observable<UserListResponseDto> {
    let params = new HttpParams()
      .set('page', page.toString())
      .set('pageSize', pageSize.toString());

    if (searchTerm && searchTerm.trim()) {
      params = params.set('searchTerm', searchTerm.trim());
    }

    if (isActive !== undefined && isActive !== null) {
      params = params.set('isActive', isActive.toString());
    }

    return this.http.get<UserListResponseDto>(this.baseUrl, { params });
  }

  getSections(): Observable<SectionMetadataDto[]> {
    return this.http.get<SectionMetadataDto[]>(`${this.baseUrl}/sections`);
  }

  getUserById(id: number): Observable<UserSummaryDto> {
    return this.http.get<UserSummaryDto>(`${this.baseUrl}/${id}`);
  }

  createUser(request: CreateUserRequest): Observable<UserSummaryDto> {
    return this.http.post<UserSummaryDto>(this.baseUrl, request);
  }

  updateUser(id: number, request: UpdateUserRequest): Observable<UserSummaryDto> {
    return this.http.put<UserSummaryDto>(`${this.baseUrl}/${id}`, request);
  }

  toggleUserStatus(id: number, isActive: boolean): Observable<void> {
    return this.http.put<void>(`${this.baseUrl}/${id}/status`, { isActive });
  }

  resetPassword(id: number, newPassword: string): Observable<void> {
    return this.http.put<void>(`${this.baseUrl}/${id}/password`, { newPassword });
  }

  updateSections(id: number, sections: string[]): Observable<UserSummaryDto> {
    return this.http.put<UserSummaryDto>(`${this.baseUrl}/${id}/sections`, { sections });
  }

  deleteUser(id: number): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/${id}`);
  }
}
