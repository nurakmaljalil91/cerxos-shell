import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../../environments/environment';
import {
  AssignRoleToUserCommand,
  BaseResponseOfPaginatedEnumerableOfUserDto,
  BaseResponseOfPaginatedEnumerableOfUserLoginAttemptDto,
  BaseResponseOfPaginatedEnumerableOfUserSignInSessionDto,
  BaseResponseOfUserDto,
  BaseResponseOfUserSignInSessionDto,
  CreateUserCommand,
  UpdateUserCommand,
} from '../../../shared/models/model';
import { UsersMock } from './users.mock';
import { QueryRequest } from '../../../shared/models/query-request';

@Injectable({
  providedIn: 'root',
})
export class UsersService {
  private readonly http = inject(HttpClient);
  private readonly mock = inject(UsersMock);
  private readonly usersEndpoint = `${environment.apiBaseUrl}/api/users`;

  getUsers(query: QueryRequest): Observable<BaseResponseOfPaginatedEnumerableOfUserDto> {
    if (environment.testMode) {
      return this.mock.getUsers(query);
    }

    let params = new HttpParams().set('page', String(query.page)).set('total', String(query.total));

    if (query.sortBy) {
      params = params.set('sortBy', query.sortBy).set('descending', String(!!query.descending));
    }

    if (query.filter) {
      params = params.set('filter', query.filter);
    }

    return this.http.get<BaseResponseOfPaginatedEnumerableOfUserDto>(this.usersEndpoint, {
      params,
    });
  }

  getMyUser(): Observable<BaseResponseOfUserDto> {
    if (environment.testMode) {
      return this.mock.getMyUser();
    }

    return this.http.get<BaseResponseOfUserDto>(`${this.usersEndpoint}/me`);
  }

  getUserSessions(
    userId: string,
    page: number,
    total: number,
  ): Observable<BaseResponseOfPaginatedEnumerableOfUserSignInSessionDto> {
    if (environment.testMode) {
      return this.mock.getUserSessions(userId, page, total);
    }

    return this.http.get<BaseResponseOfPaginatedEnumerableOfUserSignInSessionDto>(
      `${this.usersEndpoint}/${userId}/sessions`,
      { params: { page, total } },
    );
  }

  getUserLoginAttempts(
    userId: string,
    page: number,
    total: number,
  ): Observable<BaseResponseOfPaginatedEnumerableOfUserLoginAttemptDto> {
    if (environment.testMode) {
      return this.mock.getUserLoginAttempts(userId, page, total);
    }

    return this.http.get<BaseResponseOfPaginatedEnumerableOfUserLoginAttemptDto>(
      `${this.usersEndpoint}/${userId}/login-attempts`,
      { params: { page, total } },
    );
  }

  revokeUserSession(
    userId: string,
    sessionId: string,
  ): Observable<BaseResponseOfUserSignInSessionDto> {
    if (environment.testMode) {
      return this.mock.revokeUserSession(userId, sessionId);
    }

    return this.http.post<BaseResponseOfUserSignInSessionDto>(
      `${this.usersEndpoint}/${userId}/sessions/${sessionId}/revoke`,
      {},
    );
  }

  createUser(command: CreateUserCommand): Observable<BaseResponseOfUserDto> {
    if (environment.testMode) {
      return this.mock.createUser(command);
    }

    return this.http.post<BaseResponseOfUserDto>(this.usersEndpoint, command);
  }

  updateUser(userId: string, command: UpdateUserCommand): Observable<BaseResponseOfUserDto> {
    if (environment.testMode) {
      return this.mock.updateUser(userId, command);
    }

    return this.http.patch<BaseResponseOfUserDto>(`${this.usersEndpoint}/${userId}`, command);
  }

  assignRoleToUser(
    userId: string,
    command: AssignRoleToUserCommand,
  ): Observable<BaseResponseOfUserDto> {
    if (environment.testMode) {
      return this.mock.assignRoleToUser(userId, command);
    }

    return this.http.post<BaseResponseOfUserDto>(
      `${this.usersEndpoint}/${userId}/assign-role`,
      command,
    );
  }

  unassignRoleFromUser(userId: string, roleId: string): Observable<BaseResponseOfUserDto> {
    if (environment.testMode) {
      return this.mock.unassignRoleFromUser(userId, roleId);
    }

    return this.http.delete<BaseResponseOfUserDto>(
      `${this.usersEndpoint}/${userId}/roles/${roleId}`,
    );
  }
}
