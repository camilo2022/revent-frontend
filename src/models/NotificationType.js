import BaseModel from './BaseModel'

export default class NotificationType extends BaseModel {
  static defaults() {
    return { name: '', description: '', settings: {} }
  }
}
