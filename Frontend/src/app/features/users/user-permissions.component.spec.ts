import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router, ActivatedRoute } from '@angular/router';
import { of, throwError } from 'rxjs';
import { UserPermissionsComponent } from './user-permissions.component';
import { UsersService } from '../../core/services/users.service';
import { ToastService } from '../../core/services/toast.service';
import { SectionMetadataDto, UserSummaryDto } from '../../core/models/users.models';

describe('UserPermissionsComponent', () => {
  let component: UserPermissionsComponent;
  let fixture: ComponentFixture<UserPermissionsComponent>;
  let usersServiceSpy: jasmine.SpyObj<UsersService>;
  let toastSpy: jasmine.SpyObj<ToastService>;
  let router: Router;

  const mockSections: SectionMetadataDto[] = [
    { key: 'Dashboard', title: 'لوحة التحكم', description: 'المؤشرات' },
    { key: 'Sales', title: 'المبيعات', description: 'نقاط البيع' },
    { key: 'Products', title: 'دليل المنتجات', description: 'الكتالوج' },
    { key: 'Inventory', title: 'مراقبة المخزون', description: 'المخزون' }
  ];

  const mockUser: UserSummaryDto = {
    id: 7,
    fullName: 'خالد عبد الرحمن',
    phoneNumber: '01055443322',
    role: 'User',
    isActive: true,
    assignedSections: ['Sales'],
    createdAtUtc: '2026-11-01T10:00:00Z'
  };

  beforeEach(async () => {
    usersServiceSpy = jasmine.createSpyObj('UsersService', ['getSections', 'getUserById', 'updateSections']);
    usersServiceSpy.getSections.and.returnValue(of(mockSections));
    usersServiceSpy.getUserById.and.returnValue(of(mockUser));

    toastSpy = jasmine.createSpyObj('ToastService', ['showSuccess', 'showError', 'success', 'error']);

    await TestBed.configureTestingModule({
      imports: [UserPermissionsComponent],
      providers: [
        provideRouter([]),
        { provide: UsersService, useValue: usersServiceSpy },
        { provide: ToastService, useValue: toastSpy },
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              paramMap: {
                get: (key: string) => (key === 'id' ? '7' : null)
              }
            }
          }
        }
      ]
    }).compileComponents();

    router = TestBed.inject(Router);
    spyOn(router, 'navigate');

    fixture = TestBed.createComponent(UserPermissionsComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create the component and load sections and user assignments', () => {
    expect(component).toBeTruthy();
    expect(usersServiceSpy.getSections).toHaveBeenCalled();
    expect(usersServiceSpy.getUserById).toHaveBeenCalledWith(7);
    expect(component.sections().length).toBe(4);
    expect(component.selectedSections()).toEqual(['Sales']);
    expect(component.isSectionSelected('Sales')).toBeTrue();
    expect(component.isSectionSelected('Products')).toBeFalse();
  });

  it('should toggle sections correctly on and off', () => {
    // Add Products
    component.toggleSection('Products');
    expect(component.selectedSections()).toContain('Products');
    expect(component.selectedSections()).toContain('Sales');

    // Add Dashboard
    component.toggleSection('Dashboard');
    expect(component.selectedSections()).toContain('Dashboard');

    // Remove Sales
    component.toggleSection('Sales');
    expect(component.selectedSections()).not.toContain('Sales');
  });

  it('should select and deselect all sections', () => {
    component.selectAllSections();
    expect(component.selectedSections()).toEqual(['Dashboard', 'Sales', 'Products', 'Inventory']);

    component.deselectAllSections();
    expect(component.selectedSections()).toEqual([]);
  });

  it('should save updated sections and navigate to /settings/users on success', () => {
    usersServiceSpy.updateSections.and.returnValue(of({
      ...mockUser,
      assignedSections: ['Sales', 'Products', 'Inventory']
    }));

    component.selectedSections.set(['Sales', 'Products', 'Inventory']);
    component.onSave();

    expect(usersServiceSpy.updateSections).toHaveBeenCalledWith(7, ['Sales', 'Products', 'Inventory']);
    expect(toastSpy.showSuccess).toHaveBeenCalled();
    expect(router.navigate).toHaveBeenCalledWith(['/settings/users']);
  });

  it('should display error message if updateSections fails', () => {
    usersServiceSpy.updateSections.and.returnValue(throwError(() => ({
      error: { detail: 'فشل حفظ الصلاحيات في قاعدة البيانات' }
    })));

    component.selectedSections.set(['Products']);
    component.onSave();

    expect(component.errorMessage()).toBe('فشل حفظ الصلاحيات في قاعدة البيانات');
    expect(component.isSubmitting()).toBeFalse();
  });
});
