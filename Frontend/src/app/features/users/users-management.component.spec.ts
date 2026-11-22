import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { UsersManagementComponent } from './users-management.component';
import { UsersService } from '../../core/services/users.service';
import { AuthService } from '../../core/services/auth.service';
import { ToastService } from '../../core/services/toast.service';
import { UserSummaryDto, UserListResponseDto } from '../../core/models/users.models';

describe('UsersManagementComponent', () => {
  let component: UsersManagementComponent;
  let fixture: ComponentFixture<UsersManagementComponent>;
  let usersServiceSpy: jasmine.SpyObj<UsersService>;
  let authServiceSpy: jasmine.SpyObj<AuthService>;
  let toastSpy: jasmine.SpyObj<ToastService>;

  const mockUsers: UserSummaryDto[] = [
    {
      id: 1,
      fullName: 'المدير العام',
      phoneNumber: '01004799796',
      role: 'Admin',
      isActive: true,
      assignedSections: ['Dashboard', 'Sales', 'Products', 'Inventory', 'Purchases', 'Categories', 'Customers', 'Settings'],
      createdAtUtc: '2026-11-01T10:00:00Z'
    },
    {
      id: 2,
      fullName: 'كاشير الصباح',
      phoneNumber: '01011223344',
      role: 'User',
      isActive: true,
      assignedSections: ['Sales'],
      createdAtUtc: '2026-11-02T10:00:00Z'
    },
    {
      id: 3,
      fullName: 'مسؤول المخزن المعطل',
      phoneNumber: '01122334455',
      role: 'User',
      isActive: false,
      assignedSections: ['Inventory'],
      createdAtUtc: '2026-11-03T10:00:00Z'
    }
  ];

  const mockResponse: UserListResponseDto = {
    totalCount: 3,
    items: mockUsers,
    pageNumber: 1,
    pageSize: 50
  };

  beforeEach(async () => {
    usersServiceSpy = jasmine.createSpyObj('UsersService', ['getUsers', 'toggleUserStatus', 'deleteUser']);
    usersServiceSpy.getUsers.and.returnValue(of(mockResponse));

    authServiceSpy = jasmine.createSpyObj('AuthService', ['userId', 'isAdmin']);
    authServiceSpy.userId.and.returnValue(1);
    authServiceSpy.isAdmin.and.returnValue(true);

    toastSpy = jasmine.createSpyObj('ToastService', ['showSuccess', 'showError', 'success', 'error']);

    await TestBed.configureTestingModule({
      imports: [UsersManagementComponent],
      providers: [
        provideRouter([]),
        { provide: UsersService, useValue: usersServiceSpy },
        { provide: AuthService, useValue: authServiceSpy },
        { provide: ToastService, useValue: toastSpy }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(UsersManagementComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create the component and load users on init', () => {
    expect(component).toBeTruthy();
    expect(usersServiceSpy.getUsers).toHaveBeenCalled();
    expect(component.users().length).toBe(3);
    expect(component.totalCount()).toBe(3);
  });

  it('should identify current logged in user', () => {
    expect(component.isCurrentLoggedInUser(1)).toBeTrue();
    expect(component.isCurrentLoggedInUser(2)).toBeFalse();
  });

  it('should map section keys to readable Arabic labels', () => {
    expect(component.getSectionLabel('Sales')).toBe('المبيعات');
    expect(component.getSectionLabel('Inventory')).toBe('المخزون');
    expect(component.getSectionLabel('Dashboard')).toBe('لوحة التحكم');
  });

  it('should filter users by status', () => {
    component.setStatusFilter(true);
    expect(usersServiceSpy.getUsers).toHaveBeenCalledWith('', true, 1, 100);

    component.setStatusFilter(false);
    expect(usersServiceSpy.getUsers).toHaveBeenCalledWith('', false, 1, 100);
  });

  it('should prevent current user from deactivating themselves', () => {
    component.confirmToggleStatus(mockUsers[0]); // User ID 1 (current user)
    expect(toastSpy.showError).toHaveBeenCalledWith('لا يمكنك تغيير حالة الحساب الخاص بك أثناء تسجيل الدخول');
    expect(component.isConfirmDeactivateOpen()).toBeFalse();
  });

  it('should toggle status of other users after confirmation', () => {
    usersServiceSpy.toggleUserStatus.and.returnValue(of(void 0));

    component.confirmToggleStatus(mockUsers[1]); // User ID 2 (active cashier)
    expect(component.isConfirmDeactivateOpen()).toBeTrue();
    expect(component.userToToggle()?.id).toBe(2);

    component.executeToggleStatus();
    expect(usersServiceSpy.toggleUserStatus).toHaveBeenCalledWith(2, false);
    expect(toastSpy.showSuccess).toHaveBeenCalledWith('تم تعطيل حساب المستخدم بنجاح');
    expect(component.isConfirmDeactivateOpen()).toBeFalse();
  });

  it('should render dedicated route links for Add, Edit, and Permissions in template', () => {
    const compiled = fixture.nativeElement as HTMLElement;

    // Add user button link
    const addBtn = compiled.querySelector('a[href="/settings/users/create"]');
    expect(addBtn).toBeTruthy();

    // Edit link for User #2
    const editLink = compiled.querySelector('a[href="/settings/users/2/edit"]');
    expect(editLink).toBeTruthy();

    // Permissions link for User #2
    const permLink = compiled.querySelector('a[href="/settings/users/2/permissions"]');
    expect(permLink).toBeTruthy();
  });

  it('should prevent current user from deleting their own account', () => {
    component.confirmDeleteUser(mockUsers[0]); // User ID 1 (current logged-in user)
    expect(toastSpy.showError).toHaveBeenCalledWith('لا يمكنك حذف الحساب الخاص بك المسجل به حالياً');
    expect(component.isConfirmDeleteOpen()).toBeFalse();
  });

  it('should soft-delete other users after confirmation modal and refresh list', () => {
    usersServiceSpy.deleteUser.and.returnValue(of(void 0));

    component.confirmDeleteUser(mockUsers[1]); // User ID 2
    expect(component.isConfirmDeleteOpen()).toBeTrue();
    expect(component.userToDelete()?.id).toBe(2);

    component.executeDeleteUser();
    expect(usersServiceSpy.deleteUser).toHaveBeenCalledWith(2);
    expect(toastSpy.showSuccess).toHaveBeenCalledWith('تم حذف حساب المستخدم "كاشير الصباح" بنجاح');
    expect(component.isConfirmDeleteOpen()).toBeFalse();
  });

  it('should render mobile user cards container with responsive class block md:hidden', () => {
    const compiled = fixture.nativeElement as HTMLElement;
    const mobileContainer = compiled.querySelector('[data-testid="mobile-user-cards"]');
    expect(mobileContainer).toBeTruthy();
    expect(mobileContainer?.classList.contains('md:hidden')).toBeTrue();
  });

  it('should render sales visibility scope badges for Admin (كافة المبيعات) and User (مبيعاته فقط)', () => {
    const compiled = fixture.nativeElement as HTMLElement;
    // Check table headers
    const ths = Array.from(compiled.querySelectorAll('th')).map(th => th.textContent?.trim());
    expect(ths).toContain('نطاق المبيعات');

    // Admin should display كافة المبيعات
    expect(compiled.textContent).toContain('كافة المبيعات');
    // User without AllSales should display مبيعاته فقط
    expect(compiled.textContent).toContain('مبيعاته فقط');
  });
});
