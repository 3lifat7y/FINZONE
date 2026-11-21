import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { UsersService } from './users.service';
import { environment } from '../../../environments/environment';

describe('UsersService', () => {
  let service: UsersService;
  let httpMock: HttpTestingController;
  const baseUrl = `${environment.apiBaseUrl}/users`;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        UsersService,
        provideHttpClient(),
        provideHttpClientTesting()
      ]
    });

    service = TestBed.inject(UsersService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  it('should fetch users with pagination and search term', () => {
    service.getUsers('محمد', true, 1, 50).subscribe((res) => {
      expect(res.totalCount).toBe(1);
      expect(res.items.length).toBe(1);
    });

    const req = httpMock.expectOne((r) => r.url === baseUrl && r.params.get('searchTerm') === 'محمد' && r.params.get('isActive') === 'true');
    expect(req.request.method).toBe('GET');
    req.flush({ totalCount: 1, items: [{ id: 1, fullName: 'محمد أحمد' }], pageNumber: 1, pageSize: 50 });
  });

  it('should soft delete user via DELETE /api/v1/users/:id', () => {
    service.deleteUser(5).subscribe();

    const req = httpMock.expectOne(`${baseUrl}/5`);
    expect(req.request.method).toBe('DELETE');
    req.flush(null);
  });
});
