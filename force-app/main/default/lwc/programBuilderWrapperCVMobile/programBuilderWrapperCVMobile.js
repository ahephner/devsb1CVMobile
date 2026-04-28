import { LightningElement, api } from 'lwc';

export default class ProgramBuilderWrapperCVMobile extends LightningElement {
    @api recordId;

    currentView = 'apps';
    selectedAppId;
    selectedAreaId;

    get isAppsView() {
        return this.currentView === 'apps';
    }

    get isUpdateView() {
        return this.currentView === 'update';
    }

    get isAreasView() {
        return this.currentView === 'areas';
    }

    get showBackButton() {
        return !this.isAppsView;
    }

    handleDetails(event) {
        this.selectedAppId = event.detail.appId;
        this.selectedAreaId = event.detail.areaId;
        this.currentView = 'update';
    }

    handleNewClick() {
        this.currentView = 'areas';
    }

    handleBack() {
        if (this.isUpdateView || this.isAreasView) {
            this.currentView = 'apps';
        }
    }

    handleBackToApps() {
        this.currentView = 'apps';
    }

    handleSaved() {
        this.currentView = 'apps';
        this.handleRefreshApps();
    }

    handleRefreshApps() {
        const appList = this.template.querySelector('c-app-data-table-c-v-mobile');
        if (appList && typeof appList.refreshList === 'function') {
            appList.refreshList();
        }
    }
}